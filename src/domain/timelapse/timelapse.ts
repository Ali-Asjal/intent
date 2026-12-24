/** The rules for turning saved frames into a clip. Times are milliseconds unless said. */

export const videoFps = 30;

export const aspectRatios = ['16:9', '9:16', '1:1'] as const;
export type AspectRatio = (typeof aspectRatios)[number];

/** Which part of the picture is kept when cropping: 0 is left or top, 1 right or bottom. */
export type Focus = { x: number; y: number };

const longestSeconds = 30;
/** A short session plays slower than 30x, so that there is something to watch and edit. */
const shortSeconds = 10;
const fewestFramesPerSecond = 6;

/**
 * How many video frames a session's base clip has: 30x, but never over half a minute, and slower
 * for a few minutes of work. Gaps and pauses have no frames, so they take no time.
 */
export function clipFrameCount(frameCount: number, intervalMs: number): number {
  if (frameCount <= 0) return 0;
  const atThirty = (frameCount * intervalMs) / 1000 / 30;
  const least = Math.min(shortSeconds, frameCount / fewestFramesPerSecond);
  return Math.round(Math.min(longestSeconds, Math.max(atThirty, least)) * videoFps);
}

/** Which saved frame each video frame shows, spread evenly. Never goes backwards. */
export function sourceIndex(output: number, outputCount: number, frameCount: number): number {
  return Math.min(frameCount - 1, Math.floor((output * frameCount) / outputCount));
}

const even = (value: number) => Math.max(2, Math.round(value / 2) * 2);

const ratios: Record<AspectRatio, number> = { '16:9': 16 / 9, '9:16': 9 / 16, '1:1': 1 };

/**
 * The size of the video for a camera picture of this size: 1080p from a 1080p camera, 720p from a
 * 720p one. H.264 needs even numbers.
 */
export function videoSize(aspectRatio: AspectRatio, sourceWidth: number, sourceHeight: number) {
  const short = even(Math.min(1080, sourceWidth, sourceHeight));
  const ratio = ratios[aspectRatio];
  return ratio >= 1
    ? { width: even(short * ratio), height: short }
    : { width: short, height: even(short / ratio) };
}

/** The part of the camera picture to draw, so that it fills the video without stretching. */
export function cropRect(
  sourceWidth: number,
  sourceHeight: number,
  width: number,
  height: number,
  focus: Focus,
) {
  const scale = Math.max(width / sourceWidth, height / sourceHeight);
  const cropWidth = width / scale;
  const cropHeight = height / scale;
  return {
    x: (sourceWidth - cropWidth) * focus.x,
    y: (sourceHeight - cropHeight) * focus.y,
    width: cropWidth,
    height: cropHeight,
  };
}

/** About 8 Mbps at 1080p, and in proportion for smaller videos. */
export const bitrateFor = (width: number, height: number) =>
  Math.round((width * height * 8_000_000) / (1920 * 1080));

/** A name for the downloaded file. Never the title, which could be private. */
export const fileName = (date: string, aspectRatio: AspectRatio, mimeType: string) =>
  `intent-${date}-${aspectRatio.replace(':', 'x')}.${mimeType.includes('webm') ? 'webm' : 'mp4'}`;
