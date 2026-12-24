# 9. Capture engine

Status: accepted, 24 December 2026

## Context

[ADR 7](0007-capture.md) chose sampled frames. The engine around them has to keep the camera in
step with the session, and survive reloads, crashes, a second tab and a full disk.

## Decision

- Starting a session asks whether to record it or only time it, with neither chosen beforehand.
  The camera can be turned on or off from the focus view at any point after.
- A worker samples, compresses and saves. Each frame, the count and any thinning are one
  transaction, so a crash leaves them agreeing.
- A browser lock allows one recording tab.
- A recording left marked as running, with the lock free, was interrupted. The camera stays off
  until the person resumes it or finishes the session at its last frame.
- Gaps are judged by the wall clock, which keeps going through sleep. Frames are chosen by their
  own timestamps.
- Footage is tagged with its account, and read only through a store made for that account.

## Consequences

- Recording starts only where the browser can also encode the video, so Chrome or Edge on a
  computer.
- A pause or finish made on another device reaches the recording tab within about a minute. From
  another tab it is immediate.
- Gaps are stored with the recording but not yet taken out of focus time.
- Session changes still need a connection. Recording itself doesn't.
- A real webcam, sleep, unplugging and full storage have only been simulated or not tried.
