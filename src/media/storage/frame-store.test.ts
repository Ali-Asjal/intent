import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createFrameStore } from './frame-store';
import { uneditedFor } from '@/domain/timelapse/edit';

const image = (text: string) => new Blob([text], { type: 'image/jpeg' });

/** A recording of `count` frames a second apart, for a new session and owner. */
async function recorded(count: number, ceiling?: number) {
  const ownerId = crypto.randomUUID();
  const sessionId = crypto.randomUUID();
  const store = createFrameStore(ownerId, { ceiling });
  await store.open(sessionId, 0);
  for (let index = 0; index < count; index += 1) {
    await store.add(sessionId, image(String(index)), index * 1000);
  }
  return { store, sessionId, ownerId };
}

describe('saving frames', () => {
  it('keeps each frame, in order, and counts them', async () => {
    const { store, sessionId } = await recorded(3);

    expect(await store.frameKeys(sessionId)).toEqual([0, 1, 2]);
    expect(await store.find(sessionId)).toMatchObject({ frameCount: 3, lastFrameAt: 2000 });
    expect(await (await store.frame(sessionId, 1))?.image.text()).toBe('1');
  });

  it('halves the frames and doubles the interval at the ceiling', async () => {
    const { store, sessionId } = await recorded(8, 8);

    expect(await store.frameKeys(sessionId)).toEqual([0, 2, 4, 6]);
    expect(await store.find(sessionId)).toMatchObject({ frameCount: 4, intervalMs: 2000 });
  });

  it('stays below the ceiling however long the recording', async () => {
    const { store, sessionId } = await recorded(100, 8);

    const capture = await store.find(sessionId);
    expect(capture?.frameCount).toBe((await store.frameKeys(sessionId)).length);
    expect(capture?.frameCount).toBeLessThan(8);
    expect(capture?.frameCount).toBeGreaterThanOrEqual(4);
    expect((await store.frameKeys(sessionId))[0]).toBe(0);
  });

  it('carries on the numbering after being opened again', async () => {
    const { store, sessionId } = await recorded(2);

    await store.open(sessionId, 9000);
    await store.add(sessionId, image('after'), 9000);

    expect(await store.frameKeys(sessionId)).toEqual([0, 1, 2]);
  });
});

describe('gaps', () => {
  it('records time with no frames, such as sleep', async () => {
    const { store, sessionId } = await recorded(2);

    const capture = await store.add(sessionId, image('late'), 600_000);

    expect(capture.gaps).toEqual([{ from: 1000, to: 600_000 }]);
  });

  it('does not count a pause', async () => {
    const { store, sessionId } = await recorded(2);

    await store.setStatus(sessionId, 'paused');
    await store.open(sessionId, 600_000);

    expect((await store.add(sessionId, image('back'), 600_000)).gaps).toEqual([]);
  });

  it('records a gap that was never followed by a frame, only once', async () => {
    const { store, sessionId } = await recorded(2);

    await store.noteGap(sessionId, 60_000);
    const capture = await store.add(sessionId, image('back'), 90_000);

    expect(capture.gaps).toEqual([{ from: 1000, to: 60_000 }]);
  });
});

describe('ownership', () => {
  it('hides a recording from another account and will not change it', async () => {
    const { store, sessionId } = await recorded(2);
    const other = createFrameStore(crypto.randomUUID());

    expect(await other.find(sessionId)).toBeNull();
    expect(await other.list()).toEqual([]);
    expect(await other.frameKeys(sessionId)).toEqual([]);
    expect(await other.frame(sessionId, 0)).toBeNull();
    await expect(other.open(sessionId, 0)).rejects.toThrow('another account');
    await expect(other.add(sessionId, image('x'), 0)).rejects.toThrow('no such recording');
    await other.setStatus(sessionId, 'stopped');
    await other.remove(sessionId);
    await other.removeAll();

    expect(await store.find(sessionId)).toMatchObject({ status: 'recording', frameCount: 2 });
  });

  it('removes a recording with all its frames', async () => {
    const { store, sessionId } = await recorded(3);

    await store.removeAll();

    expect(await store.find(sessionId)).toBeNull();
    await store.open(sessionId, 0);
    expect(await store.frameKeys(sessionId)).toEqual([]);
  });
});

const video = (sessionId: string, id: string = crypto.randomUUID()) => ({
  id,
  sessionId,
  createdAt: 1,
  video: new Blob(['video']),
  width: 1920,
  height: 1080,
  fps: 30,
  durationMs: 1000,
  mimeType: 'video/mp4',
  aspectRatio: '16:9' as const,
  times: [0],
});

describe('a clip and its edits', () => {
  it('replaces the clip made before it', async () => {
    const { store, sessionId } = await recorded(1);
    await store.saveRender(video(sessionId, 'old'));
    await store.saveRender(video(sessionId, 'new'));

    expect((await store.renders()).map((one) => one.id)).toEqual(['new']);
  });

  it('keeps the edits apart from the clip, for its own account only', async () => {
    const { store, sessionId } = await recorded(1);
    const edit = { ...uneditedFor('16:9'), speed: 2 };
    await store.setEdit(sessionId, edit);
    await createFrameStore(crypto.randomUUID()).setEdit(sessionId, uneditedFor('16:9'));
    await store.removeFrames(sessionId);

    expect((await store.find(sessionId))?.edit).toEqual(edit);
  });

  it('are kept when the frames are cleared, and go with the session', async () => {
    const { store, sessionId } = await recorded(3);
    await store.saveRender(video(sessionId));
    expect(await store.frameBytes(sessionId)).toBe(3);

    await store.removeFrames(sessionId);
    expect(await store.frameKeys(sessionId)).toEqual([]);
    expect(await store.find(sessionId)).toMatchObject({ frameCount: 0, status: 'stopped' });
    expect(await store.renders()).toHaveLength(1);

    await store.remove(sessionId);
    expect(await store.renders()).toEqual([]);
  });

  it('are seen and deleted only by their own account', async () => {
    const { store, sessionId } = await recorded(1);
    await store.saveRender(video(sessionId));
    const other = createFrameStore(crypto.randomUUID());

    await other.removeFrames(sessionId);
    await other.remove(sessionId);
    expect(await other.renders()).toEqual([]);
    await expect(other.saveRender(video(sessionId))).rejects.toThrow();
    expect(await store.renders()).toHaveLength(1);
    expect(await store.frameKeys(sessionId)).toHaveLength(1);
  });

  it('are not saved for a session deleted meanwhile', async () => {
    const { store, sessionId } = await recorded(1);
    await store.remove(sessionId);

    await expect(store.saveRender(video(sessionId))).rejects.toThrow();
  });
});
