# Media benchmarks

Prototypes that decide how Intent captures and renders timelapses. They are not part of the app.
Results are in [`docs/benchmarks/`](../../docs/benchmarks/).

Needs Google Chrome (set `CHROME_PATH` if it is elsewhere), `ffmpeg` and `ffprobe`. The memory
readings and the process handling are written for Windows.

```sh
npm run bench:media -- render                  # WebCodecs and FFmpeg.wasm, 60 s of video
npm run bench:media -- crash --repeat 3        # what survives the browser being killed
npm run bench:media -- capture --parallel      # 30 minutes, every method, size and visibility
```

Capture runs in real time, so a long run takes as long as it says:

```sh
npm run bench:media -- capture --camera real --minutes 240 --method frames --height 1080 --visibility hidden
```

| Option         | Values                                | Default   |
| -------------- | ------------------------------------- | --------- |
| `--method`     | `frames`, `recorder`                  | both      |
| `--height`     | `720`, `1080`                         | both      |
| `--visibility` | `visible`, `hidden`, `minimised`      | all three |
| `--minutes`    | length of each capture run            | `30`      |
| `--camera`     | `fake`, `real`                        | `fake`    |
| `--parallel`   | runs captures together (fake only)    | off       |
| `--engine`     | `webcodecs`, `ffmpeg-st`, `ffmpeg-mt` | all three |
| `--frames`     | frames in the rendered video (30 fps) | `1800`    |
| `--repeat`     | times to repeat a render or crash run | `1`       |

Lists are separated by commas.

## Notes

- Each run opens its own Chrome window with a throwaway profile. Don't close it.
- `--camera real` turns on the webcam without a permission prompt. Frames stay on this computer, in
  the profile (deleted after the run) and, for the recorder, in `results/`.
- `visible` runs ignore other windows covering them. `hidden` opens another tab over the page.
- Each result records what the page reported as its visibility, which is what counts.
- Keep the computer awake for the whole run, unless sleep is what you are testing.
- Raw output goes to `results/`, which Git ignores.
