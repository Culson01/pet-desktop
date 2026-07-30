import json
import sys
from pathlib import Path

import imageio.v3 as iio
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage
from rembg import new_session, remove


ROOT = Path(__file__).resolve().parents[1]
ASSET_ROOT = ROOT / "assets" / "pets"
MANIFEST = ASSET_ROOT / "manifest.json"
VIDEO_ROOT = Path(r"C:\Users\Culson\Desktop\pet\cat1-jiujiu\Video")

TARGET_FPS = 12
MAX_FRAMES = 96
MAX_SIZE = 300

VIDEO_ACTIONS = {
    "jiujiu_idle.mp4": ("idle", "idle"),
    "jiujiu_walk.mp4": ("walk", "walk"),
    "jiujiu_paw_screen.mp4": ("pawScreen", "paw"),
    "jiujiu_yawn.mp4": ("yawn", "yawn"),
    "jiujiu_stretch_stand.mp4": ("stretchStand", "stretch"),
    "jiujiu_sleep_lie.mp4": ("sleep", "sleep"),
    "jiujiu_play_ball.mp4": ("toy", "ball"),
    "jiujiu_groom_face.mp4": ("groomFace", "groom"),
    "jiujiu_scratch_ear.mp4": ("scratchEar", "scratch"),
    "jiujiu_happy_jump.mp4": ("happyJump", "jump"),
    "jiujiu_bite_cursor.mp4": ("biteCursor", "bite"),
    "jiujiu_drag_struggle.mp4": ("dragStruggle", "drag"),
    "jiujiu_look_cursor.mp4": ("lookCursor", "look"),
}

AI_CUTOUT_ACTIONS = set(action for action, _prefix in VIDEO_ACTIONS.values())
STABILIZED_ACTIONS = {"idle", "walk", "lookCursor", "dragStruggle"}


def smoothstep(edge0: float, edge1: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - edge0) / (edge1 - edge0), 0, 1)
    return t * t * (3 - 2 * t)


def estimate_key(rgb: np.ndarray) -> np.ndarray:
    h, w, _ = rgb.shape
    band = max(8, min(h, w) // 18)
    border = np.concatenate(
        [
            rgb[:band, :, :].reshape(-1, 3),
            rgb[-band:, :, :].reshape(-1, 3),
            rgb[:, :band, :].reshape(-1, 3),
            rgb[:, -band:, :].reshape(-1, 3),
        ],
        axis=0,
    )
    return np.median(border, axis=0)


def chroma_cutout(frame: np.ndarray, key: np.ndarray) -> Image.Image:
    rgb = frame[:, :, :3].astype(np.float32)
    dist = np.linalg.norm(rgb - key.astype(np.float32), axis=2)
    alpha = smoothstep(32, 96, dist)

    max_channel = rgb.max(axis=2)
    min_channel = rgb.min(axis=2)
    saturation = max_channel - min_channel
    keyed_channel = int(np.argmax(key))
    key_dominance = rgb[:, :, keyed_channel] - np.delete(rgb, keyed_channel, axis=2).max(axis=2)
    likely_key = (saturation > 28) & (key_dominance > 12) & (dist < 128)
    alpha = np.where(likely_key, np.minimum(alpha, smoothstep(76, 138, dist)), alpha)

    alpha = np.where(alpha < 0.28, 0, alpha)
    alpha_u8 = (alpha * 255).astype(np.uint8)
    alpha_u8 = cleanup_alpha(alpha_u8)
    image = Image.fromarray(np.dstack([frame[:, :, :3], alpha_u8]), "RGBA")
    softened = image.getchannel("A").filter(ImageFilter.GaussianBlur(radius=0.55))
    image.putalpha(softened)
    return image


def ai_cutout(frame: np.ndarray, session) -> Image.Image:
    image = Image.fromarray(frame[:, :, :3], "RGB").convert("RGBA")
    image.thumbnail((1280, 1280), Image.Resampling.LANCZOS)
    cutout = remove(
        image,
        session=session,
        post_process_mask=True,
        alpha_matting=False,
    ).convert("RGBA")
    alpha = refine_alpha(np.array(cutout.getchannel("A")))
    cutout.putalpha(Image.fromarray(alpha, "L"))
    return cutout


def cleanup_alpha(alpha: np.ndarray) -> np.ndarray:
    mask = alpha > 24
    labels, count = ndimage.label(mask)
    if count == 0:
        return alpha

    areas = np.bincount(labels.ravel())
    height, width = alpha.shape
    min_area = max(260, int(width * height * 0.00085))
    kept = np.zeros_like(mask, dtype=bool)
    center_x = width / 2

    for label in range(1, count + 1):
        component = labels == label
        area = areas[label]
        if area < min_area:
            continue
        ys, xs = np.where(component)
        comp_center_x = float(xs.mean())
        comp_bottom = int(ys.max())
        comp_width = int(xs.max() - xs.min() + 1)

        near_corner = comp_center_x < width * 0.18 or comp_center_x > width * 0.82
        small_detached = area < width * height * 0.008 and comp_width < width * 0.18
        if near_corner and small_detached and comp_bottom > height * 0.55:
            continue

        lower_right_logo = (
            comp_center_x > width * 0.62
            and comp_bottom > height * 0.72
            and area < width * height * 0.018
            and comp_width < width * 0.28
        )
        if lower_right_logo:
            continue

        distance_from_center = abs(comp_center_x - center_x) / width
        if area > min_area * 3 or distance_from_center < 0.42:
            kept |= component

    return np.where(kept, alpha, 0).astype(np.uint8)


def refine_alpha(alpha: np.ndarray) -> np.ndarray:
    alpha = cleanup_alpha(alpha)
    alpha = Image.fromarray(alpha, "L").filter(ImageFilter.MedianFilter(size=3))
    alpha = np.array(alpha)
    alpha = np.where(alpha < 54, 0, alpha)
    alpha = np.where(alpha > 214, 255, alpha)
    alpha = ndimage.binary_opening(alpha > 0, structure=np.ones((2, 2))).astype(np.uint8) * alpha
    alpha = Image.fromarray(alpha.astype(np.uint8), "L").filter(ImageFilter.GaussianBlur(radius=0.08))
    alpha = np.array(alpha)
    alpha = np.where(alpha < 38, 0, alpha)
    alpha = np.where(alpha > 226, 255, alpha)
    return alpha.astype(np.uint8)


def remove_background_spill(image: Image.Image, key: np.ndarray) -> Image.Image:
    rgba = np.array(image).astype(np.float32)
    rgb = rgba[:, :, :3]
    alpha = rgba[:, :, 3:4] / 255.0
    key_rgb = key.astype(np.float32).reshape(1, 1, 3)
    edge = (alpha > 0.04) & (alpha < 0.96)
    denom = np.maximum(alpha, 0.18)
    foreground = np.clip((rgb - (1.0 - alpha) * key_rgb) / denom, 0, 255)
    strength = np.clip((1.0 - alpha) * 1.05, 0, 0.88)
    rgba[:, :, :3] = np.where(edge, rgb * (1.0 - strength) + foreground * strength, rgb)
    return Image.fromarray(np.clip(rgba, 0, 255).astype(np.uint8), "RGBA")


def read_selected_frames(video_path: Path) -> list[np.ndarray]:
    meta = iio.immeta(video_path)
    fps = float(meta.get("fps") or 30)
    step = max(1, round(fps / TARGET_FPS))
    frames = []
    for index, frame in enumerate(iio.imiter(video_path)):
        if index % step:
            continue
        frames.append(frame[:, :, :3])
        if len(frames) >= MAX_FRAMES:
            break
    if not frames:
        raise RuntimeError(f"No frames read from {video_path}")
    return frames


def union_bbox(images: list[Image.Image]) -> tuple[int, int, int, int]:
    left, top = 10**9, 10**9
    right, bottom = 0, 0
    for image in images:
        bbox = image.getchannel("A").point(lambda value: 255 if value > 16 else 0).getbbox()
        if not bbox:
            continue
        left = min(left, bbox[0])
        top = min(top, bbox[1])
        right = max(right, bbox[2])
        bottom = max(bottom, bbox[3])
    if left == 10**9:
        return (0, 0, images[0].width, images[0].height)
    pad = 26
    return (
        max(0, left - pad),
        max(0, top - pad),
        min(images[0].width, right + pad),
        min(images[0].height, bottom + pad),
    )


def resize_stable(images: list[Image.Image]) -> list[Image.Image]:
    width = max(image.width for image in images)
    height = max(image.height for image in images)
    scale = min(1.0, MAX_SIZE / max(width, height))
    out_size = (max(1, round(width * scale)), max(1, round(height * scale)))
    resized = []
    for image in images:
        canvas = Image.new("RGBA", (width, height), (0, 0, 0, 0))
        canvas.alpha_composite(image, (0, 0))
        if scale < 1:
            canvas = canvas.resize(out_size, Image.Resampling.LANCZOS)
        resized.append(canvas)
    return resized


def body_anchor(image: Image.Image) -> tuple[float, float] | None:
    alpha = np.array(image.getchannel("A"))
    height, width = alpha.shape
    mask = alpha > 96
    ys, xs = np.where(mask)
    if len(xs) < 120:
        return None

    body_band = (ys > height * 0.32) & (ys < height * 0.96)
    xs = xs[body_band]
    ys = ys[body_band]
    if len(xs) < 120:
        return None

    return float(np.median(xs)), float(np.percentile(ys, 94))


def translate_image(image: Image.Image, dx: int, dy: int) -> Image.Image:
    canvas = Image.new("RGBA", image.size, (0, 0, 0, 0))
    canvas.alpha_composite(image, (dx, dy))
    return canvas


def stabilize_body(images: list[Image.Image]) -> list[Image.Image]:
    anchors = [body_anchor(image) for image in images]
    valid = [anchor for anchor in anchors if anchor is not None]
    if len(valid) < max(3, len(images) // 3):
        return images

    target_x = float(np.median([anchor[0] for anchor in valid]))
    target_y = float(np.median([anchor[1] for anchor in valid]))
    stabilized = []
    for image, anchor in zip(images, anchors):
        if anchor is None:
            stabilized.append(image)
            continue
        dx = int(np.clip(round(target_x - anchor[0]), -18, 18))
        dy = int(np.clip(round(target_y - anchor[1]), -8, 8))
        stabilized.append(translate_image(image, dx, dy))
    return stabilized


def process_video(video_path: Path, action: str, prefix: str) -> list[str]:
    frames = read_selected_frames(video_path)
    key = estimate_key(frames[0])
    if action in AI_CUTOUT_ACTIONS:
        session = new_session("u2netp")
        cutouts = [remove_background_spill(ai_cutout(frame, session), key) for frame in frames]
    else:
        cutouts = [chroma_cutout(frame, key) for frame in frames]
    bbox = union_bbox(cutouts)
    cropped = [image.crop(bbox) for image in cutouts]
    if action in STABILIZED_ACTIONS:
        cropped = stabilize_body(cropped)
    stable = resize_stable(cropped)

    target_dir = ASSET_ROOT / "jiujiu" / "video" / action
    target_dir.mkdir(parents=True, exist_ok=True)
    for old in target_dir.glob("*.png"):
        old.unlink()

    rels = []
    for index, image in enumerate(stable, 1):
        out = target_dir / f"{prefix}-{index:03d}.png"
        image.save(out, "PNG", optimize=True, compress_level=9)
        rels.append(out.relative_to(ASSET_ROOT).as_posix())
    print(f"{video_path.name}: {len(rels)} frames, key={tuple(round(float(v), 1) for v in key)}")
    return rels


def main() -> int:
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    actions = manifest["pets"]["jiujiu"]["actions"]
    processed = set()

    for file_name, (action, prefix) in VIDEO_ACTIONS.items():
        if action in processed:
            continue
        video = VIDEO_ROOT / file_name
        if not video.exists():
            print(f"missing: {video}", file=sys.stderr)
            continue
        actions[action] = process_video(video, action, prefix)
        processed.add(action)

    actions["follow"] = list(actions["walk"])
    actions["avoid"] = list(actions["walk"])
    actions["chase"] = list(actions.get("biteCursor") or actions.get("pawScreen") or actions["walk"])
    actions["happy"] = list(actions.get("happyJump") or actions.get("pawScreen") or actions["walk"])
    manifest["jiujiuVideoActions"] = True

    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
