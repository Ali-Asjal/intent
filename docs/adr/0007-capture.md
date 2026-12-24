# 7. Capture

Status: accepted, 24 December 2026. A 4-hour hidden run with a real webcam is still to do, and can
reopen this.

## Context

Recording has to survive hours in a hidden tab, and keep what it has if the browser dies. We
compared sampling still frames with recording video through MediaRecorder. See
[the capture benchmark](../benchmarks/capture.md).

## Decision

Sample one frame a second in a worker and save each to IndexedDB at once. Keep MediaRecorder as
the fallback behind the same interface.

Both kept up for 30 minutes while hidden. Frame sampling is preferred because:

- It lost nothing measurable in a forced crash. The recorder lost up to 0.8 s, one chunk.
- Each frame stands alone, so thinning to a ceiling and picking frames for export are simple. A
  recording would need to be decoded first.
- Its storage has a fixed limit. A recording grows for as long as the session lasts.

## Consequences

- Chrome offers `MediaStreamTrackProcessor` on the page, not in workers. The page creates it and
  transfers the stream to the worker.
- Frames are chosen by their timestamps, never by timers.
- Every frame must be closed, or the camera stalls.
- Recording stays limited to Chrome and Edge.
- If the 4-hour run misses the 5-second gap target, test MediaRecorder over the same time next, as
  the plan says.
