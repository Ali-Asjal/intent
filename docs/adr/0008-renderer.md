# 8. Renderer

Status: accepted, 24 December 2026

## Context

A finished session becomes a video in the browser. We compared WebCodecs, through Mediabunny, with
FFmpeg.wasm. See [the render benchmark](../benchmarks/render.md).

## Decision

Render with WebCodecs and Mediabunny, in a worker, behind `TimelapseRenderer`. Don't ship
FFmpeg.wasm.

At 1080p, WebCodecs took 14 seconds for a 60-second video. FFmpeg.wasm took 86 seconds with
threads and 245 without, against a target of under 60. It was also a much larger download, used
more memory when threaded, and carries a GPL licence.

## Consequences

- There is no second renderer. A browser that can't encode with WebCodecs can't export, which fits
  recording being limited to Chrome and Edge. Check the codec before recording starts.
- The content security policy needs no `'wasm-unsafe-eval'` and no isolation headers for rendering.
- Read frames from IndexedDB one at a time, and close every `ImageBitmap` and `VideoFrame`.
- Times on weaker hardware are unknown, so rendering needs progress and cancel.
- FFmpeg.wasm stays a development dependency, so that the comparison can be run again.
