// Keeps one frame a second. It follows frame timestamps, not timers, which hidden tabs slow down.
import type { Sample } from '../stats.ts';
import { openDatabase, put } from './db.ts';

export interface StartCapture {
  run: string;
  frames: ReadableStream<VideoFrame>;
  intervalMs: number;
  quality: number;
}

const scope = self as unknown as {
  onmessage: (event: MessageEvent<StartCapture>) => void;
  postMessage: (message: Sample | { error: string }) => void;
};

async function capture({ run, frames, intervalMs, quality }: StartCapture) {
  const database = await openDatabase();
  const canvas = new OffscreenCanvas(1, 1);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No 2D canvas in the worker');

  const reader = frames.getReader();
  let first: number | undefined;
  let lastSlot = -1;
  for (;;) {
    const { value: frame, done } = await reader.read();
    if (done) return;
    let slot: number;
    let timestampMs: number;
    try {
      timestampMs = frame.timestamp / 1000;
      first ??= timestampMs;
      slot = Math.floor((timestampMs - first) / intervalMs);
      if (slot <= lastSlot) continue;
      canvas.width = frame.displayWidth;
      canvas.height = frame.displayHeight;
      context.drawImage(frame, 0, 0);
    } finally {
      // The camera stalls once a few frames are left open.
      frame.close();
    }
    lastSlot = slot;
    const data = await canvas.convertToBlob({ type: 'image/jpeg', quality });
    const savedAt = Date.now();
    await put(database, 'frames', { run, index: slot, savedAt, data });
    scope.postMessage({ slot, timestampMs, savedAt, bytes: data.size });
  }
}

scope.onmessage = (event) => {
  capture(event.data).catch((error: unknown) => {
    scope.postMessage({ error: String(error) });
  });
};
