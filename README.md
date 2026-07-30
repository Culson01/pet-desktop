# Pet Desktop

Current focus: Jiujiu only, driven by video frame animations.

## Current Runtime

- Loads only `jiujiu`.
- Uses video-derived PNG frame sequences for all visible actions.
- No static image fallback in the runtime path.
- No Qiqi, Lulu, or multi-pet interaction logic in the current runtime.
- Click: paw screen animation.
- Double click: ball play animation.
- Long press left mouse button, then drag: move Jiujiu freely.
- If released above the bottom area, Jiujiu stays at that height and patrols horizontally within the right 3/4 of the screen.
- After 2 minutes in the elevated area, Jiujiu walks back to the lower-right corner by itself.
- Idle behavior randomly chooses walking, stretching, yawning, sleeping, or playing.
- Walking uses the real `jiujiu_walk.mp4` frame sequence and moves more slowly across the desktop.
- `Ctrl+Alt+P`: toggle click-through mode.
- `Ctrl+Alt+R`: reload.
- Default mode is desktop click-through except when the cursor is on Jiujiu or Jiujiu is being dragged.

## Source Videos

```text
C:\Users\Culson\Desktop\pet\cat1-九九\视频
```

Expected files:

```text
jiujiu_walk.mp4
jiujiu_paw_screen.mp4
jiujiu_yawn.mp4
jiujiu_stretch.mp4
jiujiu_sleep_lie.mp4
jiujiu_play_ball.mp4
```

## Process Videos

```powershell
cd C:\Users\Culson\Documents\Demo\pet-desktop
npm run process-videos
```

This extracts 42 transparent PNG frames per action and writes them under:

```text
C:\Users\Culson\Documents\Demo\pet-desktop\assets\pets\jiujiu\video
```

The processor uses local AI background removal for all six Jiujiu actions to avoid chroma-key holes in white fur.

## Start

```powershell
cd C:\Users\Culson\Documents\Demo\pet-desktop
npm start
```

Or double click:

```text
C:\Users\Culson\Documents\Demo\pet-desktop\start-desktop-pets.cmd
```
