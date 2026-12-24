import 'fake-indexeddb/auto';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Session } from '@/contracts/sessions';
import { uneditedFor } from '@/domain/timelapse/edit';
import type { AspectRatio } from '@/domain/timelapse/timelapse';
import { RenderError, type TimelapseRenderer } from '@/media/render/renderer';
import { createFrameStore } from '@/media/storage/frame-store';
import { createRenderQueue } from './render-queue';

beforeAll(() => {
  vi.stubGlobal('navigator', {
    locks: { request: (_: string, task: () => Promise<void>) => task() },
  });
});

const sessionWith = (id: string, status: Session['status']): Session => ({
  id,
  status,
  title: 'Private plan',
  startedAt: '2026-12-24T09:00:00.000Z',
  endedAt: '2026-12-24T10:00:00.000Z',
  plannedMinutes: null,
  timerMode: 'STOPWATCH',
  pomodoro: null,
  timeZone: 'UTC',
  reflection: null,
  timeBlockId: null,
  goalId: null,
  milestoneId: null,
  goalTitle: null,
  goalColor: null,
  milestoneTitle: null,
  tag: null,
  segments: [{ startedAt: '2026-12-24T09:00:00.000Z', endedAt: '2026-12-24T10:00:00.000Z' }],
});

const clip = {
  video: new Blob(['video']),
  width: 1920,
  height: 1080,
  fps: 30,
  durationMs: 1000,
  mimeType: 'video/mp4',
  times: [0],
  poster: new Blob(['poster']),
  aspectRatio: '9:16' as const,
};

async function setup({
  frames = 3,
  status = 'COMPLETED',
  fails = false,
  recordedIn = '9:16',
}: {
  frames?: number;
  status?: Session['status'];
  fails?: boolean;
  recordedIn?: AspectRatio;
} = {}) {
  const ownerId = crypto.randomUUID();
  const sessionId = crypto.randomUUID();
  const store = createFrameStore(ownerId);
  await store.open(sessionId, 0);
  for (let index = 0; index < frames; index += 1) {
    await store.add(sessionId, new Blob(['x']), index * 1000);
  }
  const makeClip = vi.fn<TimelapseRenderer['makeClip']>(() =>
    fails ? Promise.reject(new RenderError('unsupported')) : Promise.resolve(clip),
  );
  const onSaved = vi.fn(() => Promise.resolve());
  const session = sessionWith(sessionId, status);
  const queue = createRenderQueue({
    ownerId,
    store,
    renderer: {
      makeClip,
      recordedShape: () => Promise.resolve(recordedIn),
      exportVideo: () => Promise.reject(new Error('Not used')),
    },
    findSession: () => Promise.resolve(session),
    onSaved,
  });
  const settled = () =>
    vi.waitFor(() => {
      expect([...queue.getState().values()].every((job) => job.state === 'failed')).toBe(true);
    });
  return { queue, store, sessionId, makeClip, onSaved, settled };
}

describe('the clip made when a session ends', () => {
  it('is made once and kept with its frame times', async () => {
    const { queue, store, sessionId, makeClip, onSaved, settled } = await setup();
    await queue.autoRender(sessionId);
    await settled();
    await queue.autoRender(sessionId);
    await settled();

    expect(makeClip).toHaveBeenCalledTimes(1);
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(await store.renders()).toEqual([expect.objectContaining({ sessionId, times: [0] })]);
  });

  it('is not made from too little footage, or for a discarded session', async () => {
    for (const options of [{ frames: 0 }, { frames: 1 }, { status: 'DISCARDED' as const }]) {
      const { queue, sessionId, makeClip, settled } = await setup(options);
      await queue.autoRender(sessionId);
      await settled();
      expect(makeClip).not.toHaveBeenCalled();
    }
  });

  it('replaces one from before clips could be edited', async () => {
    const { queue, store, sessionId, settled } = await setup();
    await store.saveRender({
      ...clip,
      times: undefined,
      id: 'old',
      sessionId,
      createdAt: 0,
      aspectRatio: '9:16',
    });
    queue.make(sessionId);
    await settled();

    const kept = await store.renders();
    expect(kept).toHaveLength(1);
    expect(kept[0]?.id).not.toBe('old');
  });

  it('makes one again that lost the shape it was recorded in, and keeps its edits', async () => {
    const { queue, store, sessionId, makeClip, settled } = await setup();
    const old = { ...clip, id: 'old', sessionId, createdAt: 0, aspectRatio: '16:9' as const };
    await store.saveRender(old);
    await store.setEdit(sessionId, { ...uneditedFor('16:9'), sticker: 'tag' });
    queue.make(sessionId);
    await settled();

    expect(await store.renders()).toEqual([
      expect.objectContaining({ aspectRatio: '9:16', asRecorded: true }),
    ]);
    expect((await store.find(sessionId))?.edit).toEqual({ ...uneditedFor('9:16'), sticker: 'tag' });
    queue.make(sessionId);
    await settled();
    expect(makeClip).toHaveBeenCalledTimes(1);
  });

  it('leaves one alone that already has it', async () => {
    const { queue, store, sessionId, makeClip, settled } = await setup({ recordedIn: '16:9' });
    const old = { ...clip, id: 'old', sessionId, createdAt: 0, aspectRatio: '16:9' as const };
    await store.saveRender(old);
    queue.make(sessionId);
    await settled();

    expect(makeClip).not.toHaveBeenCalled();
    expect(await store.renders()).toEqual([
      expect.objectContaining({ id: 'old', asRecorded: true }),
    ]);
  });

  it('says why it failed', async () => {
    const { queue, sessionId, onSaved, settled } = await setup({ fails: true });
    queue.make(sessionId);
    await settled();

    expect(queue.getState().get(sessionId)).toEqual({ state: 'failed', problem: 'unsupported' });
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('says when there is no room left to save it', async () => {
    const { queue, store, sessionId, settled } = await setup();
    vi.spyOn(store, 'saveRender').mockRejectedValue(new DOMException('', 'QuotaExceededError'));
    queue.make(sessionId);
    await settled();

    expect(queue.getState().get(sessionId)).toEqual({ state: 'failed', problem: 'storage-full' });
  });

  it('can be cancelled before it starts', async () => {
    const { queue, sessionId, makeClip, settled } = await setup();
    queue.make(sessionId);
    queue.cancel(sessionId);
    await settled();

    expect(queue.getState().size).toBe(0);
    expect(makeClip).not.toHaveBeenCalled();
  });
});
