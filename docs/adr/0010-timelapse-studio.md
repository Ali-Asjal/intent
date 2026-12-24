# 10. Timelapse studio

Status: accepted, 24 December 2026

## Context

[ADR 8](0008-renderer.md) chose the renderer. The studio has to show every edit at once, without
making a video each time or keeping several, and must keep working after the raw frames are deleted
to free space.

## Decision

- One unedited **base clip** is made when a session ends, in the tab that was following it: at
  30x and in the shape it was recorded in, which for an upright phone is 9:16, never over 30 seconds. A session of a few minutes plays slower, at no fewer than six frames a
  second, so that there is something to trim.
- The shape is the one most of three frames have, from the start, middle and end. A frame taken with
  the phone turned the other way is shown whole, with black beside it.
- Clips used to be 16:9 whatever the camera's shape. One of those is made again when it is opened, if
  it lost its shape and its raw frames are still there. Its edits are kept.
- The clip carries the time each frame was taken, so timers stay right without the raw frames.
- An edit is a small record beside the recording: sticker, timer, trim, speed, shape and crop. The
  clip is never altered, so reverting only forgets the edit.
- The preview decodes the clip in a hidden video element and draws it to a canvas with the edit on
  top. The exported file and the choices in the studio use the same drawing code.
- A download encodes the clip again with its edits, in a worker. Without edits it is the clip itself.
- MP4 with H.264, or WebM with VP9 where the browser can't encode H.264.
- Clips and edits stay in IndexedDB. The account keeps a clip's shape, length and size.
- On opening the app, footage of sessions that no longer exist is deleted, and clip details that
  could not be sent are sent again.

## Consequences

- Edited downloads are encoded twice. The clip has a higher bitrate and frequent key frames to make
  up for this, and to let the preview jump anywhere quickly.
- Slowing a long session down holds frames rather than bringing back ones the clip left out.
- Closing the tab while the clip is being made stops it. Opening the session makes it again.
- The clip is held in memory while it is written, which its 30-second limit keeps small.

Playing raw frames straight from storage was the alternative. It needs no clip, but it would have to
decode 30 large images a second, and editing would end once the frames were deleted.
