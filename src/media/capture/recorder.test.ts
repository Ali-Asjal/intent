import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import { createFrameStore } from '../storage/frame-store';
import { CaptureError, type FrameSource, type SourceEvents } from './frame-source';
import { createRecorder } from './recorder';

/** A camera that saves a frame only when told to. */
function fakeCamera(store: ReturnType<typeof createFrameStore>) {
  const camera = {
    on: false,
    busy: false,
    refuse: null as CaptureError | null,
    at: 1000,
    events: null as SourceEvents | null,
    sessionId: '',
    async frame() {
      camera.events?.onFrame(await store.add(camera.sessionId, new Blob(['f']), camera.at));
    },
  };
  const source: FrameSource = {
    isBusy: () => Promise.resolve(camera.busy),
    async start(sessionId, events) {
      if (camera.refuse) throw camera.refuse;
      await store.open(sessionId, camera.at);
      Object.assign(camera, { on: true, events, sessionId });
      return {
        stream: {} as MediaStream,
        stop: () => {
          camera.on = false;
          return Promise.resolve();
        },
      };
    },
  };
  return { camera, source };
}

function setUp(ownerId = crypto.randomUUID()) {
  const store = createFrameStore(ownerId);
  const { camera, source } = fakeCamera(store);
  const onFirstFrame = vi.fn();
  const recorder = createRecorder({ store, source, now: () => camera.at, onFirstFrame });
  const id = crypto.randomUUID();
  const active = { id, status: 'ACTIVE' } as const;
  const paused = { id, status: 'PAUSED' } as const;
  const state = () => recorder.getState();
  return { store, camera, recorder, id, active, paused, state, onFirstFrame, ownerId, source };
}

/** A session that has recorded one frame. */
async function recording() {
  const all = setUp();
  await all.recorder.sync(all.active);
  await all.recorder.record();
  await all.camera.frame();
  return all;
}

describe('choosing to record', () => {
  it('leaves the camera off until asked', async () => {
    const { recorder, camera, active, state } = setUp();

    await recorder.sync(active);

    expect(camera.on).toBe(false);
    expect(state().phase).toBe('off');
  });

  it('records once asked, and says so after the first frame only', async () => {
    const { camera, state, onFirstFrame, id } = await recording();
    await camera.frame();

    expect(camera.on).toBe(true);
    expect(state()).toMatchObject({ phase: 'recording', frameCount: 2 });
    expect(onFirstFrame).toHaveBeenCalledExactlyOnceWith(id);
  });

  it('records a new session from its start, when asked to', async () => {
    const { recorder, camera, active, state } = setUp();

    await recorder.recordWhenStarted(active.id);
    expect(camera.on).toBe(false);
    await recorder.sync(active);

    expect(camera.on).toBe(true);
    expect(state().phase).toBe('recording');
  });

  it('says why the camera could not be turned on', async () => {
    const { recorder, camera, active, state } = setUp();
    camera.refuse = new CaptureError('denied');

    await recorder.sync(active);
    await recorder.record();

    expect(state()).toMatchObject({ phase: 'off', problem: 'denied' });
  });
});

describe('following the session', () => {
  it('turns the camera off for a pause and back on after it', async () => {
    const { recorder, camera, store, id, active, paused, state } = await recording();

    await recorder.sync(paused);
    expect(camera.on).toBe(false);
    expect(state().phase).toBe('paused');
    expect(await store.find(id)).toMatchObject({ status: 'paused' });

    camera.at = 600_000;
    await recorder.sync(active);
    await camera.frame();

    expect(camera.on).toBe(true);
    expect(await store.find(id)).toMatchObject({ frameCount: 2, gaps: [] });
  });

  it('turns the camera off and keeps the frames when the session ends', async () => {
    const { recorder, camera, store, id } = await recording();

    await recorder.sync(null);

    expect(camera.on).toBe(false);
    expect(await store.find(id)).toMatchObject({ status: 'stopped', frameCount: 1 });
  });

  it('does not let a pause overtake a start', async () => {
    const { recorder, camera, active, paused } = setUp();
    await recorder.sync(active);

    await Promise.all([recorder.record(), recorder.sync(paused)]);

    expect(camera.on).toBe(false);
  });

  it('stays off once turned off', async () => {
    const { recorder, camera, active, paused, state } = await recording();

    await recorder.turnOff();
    await recorder.sync(paused);
    await recorder.sync(active);

    expect(camera.on).toBe(false);
    expect(state()).toMatchObject({ phase: 'off', frameCount: 1 });
  });

  it('deletes the frames of a discarded session', async () => {
    const { recorder, camera, store, id } = await recording();

    await recorder.remove(id);
    await recorder.sync(null);

    expect(camera.on).toBe(false);
    expect(await store.find(id)).toBeNull();
  });
});

describe('when something goes wrong', () => {
  /** The same browser after a reload: the recording is there, but no camera. */
  async function reloaded() {
    const before = await recording();
    const { camera, source } = fakeCamera(before.store);
    camera.at = 60_000;
    const recorder = createRecorder({ store: before.store, source, now: () => camera.at });
    await recorder.sync(before.active);
    return { ...before, recorder, camera, state: () => recorder.getState() };
  }

  it('offers to recover a recording left running, without turning the camera on', async () => {
    const { camera, state } = await reloaded();

    expect(camera.on).toBe(false);
    expect(state()).toMatchObject({ phase: 'interrupted', frameCount: 1, lastFrameAt: 1000 });
  });

  it('records the gap when an interrupted recording is resumed', async () => {
    const { recorder, camera, store, id } = await reloaded();

    await recorder.record();
    await camera.frame();

    expect(await store.find(id)).toMatchObject({ gaps: [{ from: 1000, to: 60_000 }] });
  });

  it('counts nothing as missing when an interrupted session ends at its last frame', async () => {
    const { recorder, store, id } = await reloaded();

    await recorder.sync(null);

    expect(await store.find(id)).toMatchObject({ status: 'stopped', gaps: [] });
  });

  it('asks before turning the camera on again after a reload while paused', async () => {
    const before = await recording();
    await before.recorder.sync(before.paused);
    const { camera, source } = fakeCamera(before.store);
    const recorder = createRecorder({ store: before.store, source });

    await recorder.sync(before.paused);
    await recorder.sync(before.active);

    expect(camera.on).toBe(false);
    expect(recorder.getState().phase).toBe('waiting');
  });

  it('keeps the frames when the camera is unplugged, and records the gap', async () => {
    const { recorder, camera, store, id, state } = await recording();

    camera.events?.onEnd('disconnected');
    camera.at = 90_000;
    await recorder.sync(null);

    expect(state().phase).toBe('off');
    expect(await store.find(id)).toMatchObject({
      frameCount: 1,
      gaps: [{ from: 1000, to: 90_000 }],
    });
  });

  it('goes on showing why it stopped while the session runs', async () => {
    const { recorder, camera, active, state } = await recording();

    camera.events?.onEnd('storage-full');
    await recorder.sync(active);

    expect(state()).toMatchObject({ phase: 'storage-full', frameCount: 1 });
  });

  it('leaves a recording alone while another tab has the camera', async () => {
    const { camera, store, id, active, paused, source } = await recording();
    camera.busy = true;
    const other = createRecorder({ store, source });

    await other.sync(paused);
    await other.sync(active);
    await other.sync(null);

    expect(await store.find(id)).toMatchObject({ status: 'recording' });
  });
});

describe('telling when a session has ended', () => {
  async function followed() {
    const all = await recording();
    const onSessionEnd = vi.fn();
    return { ...all, onSessionEnd };
  }

  it('does, once, whether or not the camera was still on', async () => {
    for (const cameraOff of [false, true]) {
      const { store, source, id, active, onSessionEnd } = await followed();
      const recorder = createRecorder({ store, source, onSessionEnd });
      await recorder.sync(active);
      await recorder.record();
      if (cameraOff) await recorder.turnOff();
      expect(onSessionEnd).not.toHaveBeenCalled();

      await recorder.sync(null);
      await recorder.sync(null);

      expect(onSessionEnd).toHaveBeenCalledExactlyOnceWith(id);
    }
  });

  it('leaves it to the tab that has the camera', async () => {
    const { camera, store, source, active, onSessionEnd } = await followed();
    camera.busy = true;
    const other = createRecorder({ store, source, onSessionEnd });

    await other.sync(active);
    await other.sync(null);

    expect(onSessionEnd).not.toHaveBeenCalled();
  });
});
