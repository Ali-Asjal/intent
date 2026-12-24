# Capture benchmark

Run on 23 December 2026 with the harness in [`benchmarks/media`](../../benchmarks/media/).

**These results are partial.** They cover 30-minute runs with Chrome's fake camera. The 2, 4 and
8-hour runs and a real webcam have not been tested.

## Setup

| Item     | Value                                                                 |
| -------- | --------------------------------------------------------------------- |
| PC       | Ryzen 9 9900X, 32 GB, GeForce RTX 5070, Windows 11                    |
| Browser  | Chrome 159                                                            |
| Camera   | Chrome's fake device                                                  |
| Frames   | 30 fps asked (20 delivered), one a second kept as JPEG at quality 0.8 |
| Recorder | 5 fps, WebM, 1.2 Mbps asked at 720p and 2.5 Mbps at 1080p, 1 s chunks |

All 12 runs ran at the same time, each in its own Chrome. Visible windows ignored being covered by others. The fake camera needs Chrome's capture
service inside the browser process, because the separate service crashes on this PC. That differs
from how a real camera runs.

A minimised window and a covered tab both report `hidden`.

## 30 minutes

Frame sampling, out of 1,801 expected frames:

| Size  | Window    | Captured | Longest gap |
| ----- | --------- | -------- | ----------- |
| 720p  | visible   | 1,801    | 1.11 s      |
| 720p  | hidden    | 1,801    | 1.08 s      |
| 720p  | minimised | 1,801    | 1.06 s      |
| 1080p | visible   | 1,801    | 1.05 s      |
| 1080p | hidden    | 1,800    | 1.06 s      |
| 1080p | minimised | 1,801    | 1.06 s      |

MediaRecorder, checked with `ffprobe`, out of about 9,000 frames:

| Size  | Window    | Frames in file | Longest gap | Size per hour |
| ----- | --------- | -------------- | ----------- | ------------- |
| 720p  | visible   | 8,997          | 1.42 s      | 57 MB         |
| 720p  | hidden    | 8,999          | 1.15 s      | 57 MB         |
| 720p  | minimised | 8,996          | 1.66 s      | 57 MB         |
| 1080p | visible   | 8,997          | 1.64 s      | 110 MB        |
| 1080p | hidden    | 8,995          | 1.84 s      | 110 MB        |
| 1080p | minimised | 8,996          | 1.81 s      | 109 MB        |

## Forced crash

Every Chrome process was ended after 20 seconds, then the same profile was reopened. Three tries
for each.

| Method   | Size  | Lost at the end |
| -------- | ----- | --------------- |
| Frames   | 720p  | none measurable |
| Frames   | 1080p | none measurable |
| Recorder | 720p  | 0.20 to 0.65 s  |
| Recorder | 1080p | 0.00 to 0.78 s  |

This is a crash of the browser, not a power cut.

## Memory

Private memory of all the run's Chrome processes rose for about the first 10 minutes, then stayed
level: around 420 MB at 720p and 560 to 720 MB at 1080p. Half an hour can't show what happens over
8 hours.

## Storing large frames

To stand in for hours of real frames, a worker saved 4,000 JPEGs of 793 KB (3.1 GB) to IndexedDB,
one at a time. None failed, stored either as `Blob`s or as raw bytes.

Doing the same on the page, not in a worker, failed after about 500 MiB while preparing the render
benchmark. Frames must be made and saved in a worker.

## Against the targets

| Measure                         | Target                | Result                        |
| ------------------------------- | --------------------- | ----------------------------- |
| Frames captured, visible tab    | At least 99%          | 100% over 30 minutes          |
| Longest gap, hidden for 4 hours | Under 5 seconds       | **Not tested.** 1.1 s over 30 |
| Loss after a forced crash       | No more than 2 frames | Met                           |
| Memory across 8 hours           | No steady growth      | **Not tested**                |

## Not measured

- **Frame size.** The fake picture is flat, so its frames (13 KB at 720p, 22 KB at 1080p) say
  nothing about real storage. The estimate of 150 KB a frame still needs a real camera.
- **A real webcam**, including low light, where cameras lower their frame rate.
- **Sleep, a locked screen, an unplugged camera and full storage.**
- **Edge.**

## Still to run

This run doesn't block the capture engine. It turns the webcam on for 4 hours. Keep the PC from sleeping.

```sh
npm run bench:media -- capture --camera real --method frames --height 1080 --visibility hidden --minutes 240
```
