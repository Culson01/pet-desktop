import sys
from pathlib import Path

from PIL import Image, ImageOps
from rembg import new_session, remove


def main() -> int:
    if len(sys.argv) != 4:
        print("usage: remove-bg.py <input> <output> <max-size>", file=sys.stderr)
        return 2

    input_path = Path(sys.argv[1])
    output_path = Path(sys.argv[2])
    max_size = int(sys.argv[3])

    image = Image.open(input_path)
    image = ImageOps.exif_transpose(image).convert("RGBA")
    image.thumbnail((1600, 1600), Image.Resampling.LANCZOS)

    session = new_session("u2netp")
    cutout = remove(
        image,
        session=session,
        post_process_mask=True,
        alpha_matting=False,
    ).convert("RGBA")

    alpha = cutout.getchannel("A")
    bbox = alpha.getbbox()
    if bbox:
        pad = 18
        left = max(0, bbox[0] - pad)
        top = max(0, bbox[1] - pad)
        right = min(cutout.width, bbox[2] + pad)
        bottom = min(cutout.height, bbox[3] + pad)
        cutout = cutout.crop((left, top, right, bottom))

    cutout.thumbnail((max_size, max_size), Image.Resampling.LANCZOS)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    cutout.save(output_path, "PNG", optimize=True, compress_level=9)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
