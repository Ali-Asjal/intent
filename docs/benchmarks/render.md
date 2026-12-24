# Render benchmark

Run on 24 December 2026 with the harness in [`benchmarks/media`](../../benchmarks/media/).

## Setup

| Item        | Value                                                                |
| ----------- | -------------------------------------------------------------------- |
| PC          | Ryzen 9 9900X, 32 GB, GeForce RTX 5070, Windows 11                   |
| Browser     | Chrome 159                                                           |
| Task        | 1,800 JPEG frames to a 60-second, 30 fps H.264 MP4                   |
| Frames      | Generated scene with noise, about 147 KB at 720p and 328 KB at 1080p |
| Bitrate     | 4 Mbps at 720p, 8 Mbps at 1080p                                      |
| WebCodecs   | Mediabunny 1.66.8 in a worker, browser's default hardware preference |
| FFmpeg.wasm | 0.13.0, `libx264`, `veryfast` preset                                 |

The time covers reading the frames, decoding and encoding. It leaves out making the source frames
and loading the engine. Similarity is SSIM against every tenth source frame, where 1 is identical.

## Results

| Engine                | Size  | Time    | File    | Similarity | Peak memory |
| --------------------- | ----- | ------- | ------- | ---------- | ----------- |
| WebCodecs             | 720p  | 7.8 s   | 32.2 MB | 0.798      | 1.2 GB      |
| FFmpeg.wasm, 1 thread | 720p  | 108.7 s | 28.6 MB | 0.751      | 1.0 GB      |
| FFmpeg.wasm, threaded | 720p  | 37.6 s  | 28.7 MB | 0.746      | 2.4 GB      |
| WebCodecs             | 1080p | 13.9 s  | 61.9 MB | 0.792      | 1.0 GB      |
| FFmpeg.wasm, 1 thread | 1080p | 244.8 s | 57.4 MB | 0.726      | 1.5 GB      |
| FFmpeg.wasm, threaded | 1080p | 85.8 s  | 57.7 MB | 0.723      | 2.8 GB      |

WebCodecs was run three times at each size, with times within a second. Each FFmpeg.wasm row
is a single run. Memory is the private memory of all Chrome's processes.

The target is under 60 seconds for 1080p. Only WebCodecs meets it.

Similarity is low for all of them because noise is hard to keep at these bitrates. Compare the
engines with each other, not with 1. FFmpeg.wasm's files are about 7 to 11% smaller, which
accounts for some of the difference.

## Other costs

- FFmpeg.wasm's engine is a 33 to 35 MB download. Mediabunny is under 1 MB.
- FFmpeg.wasm's core is licensed GPL-2.0-or-later. Mediabunny is MPL-2.0.
- The threaded build needs a cross-origin isolated page.

## Not measured

- A weaker PC, or one without hardware encoding.
- Real webcam frames.
- The 9:16 and 1:1 shapes.
- Faster FFmpeg presets, which would trade quality for time.
