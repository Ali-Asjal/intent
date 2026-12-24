/**
 * Makes sessions' clips one at a time, above whichever page is open, and keeps track of how far
 * each has got. One lock per session stops two tabs making the same one.
 */
import type { Session } from '@/contracts/sessions';
import { isFinished } from '@/domain/sessions/session';
import { reshaped } from '@/domain/timelapse/edit';
import { RenderError, type RenderProblem, type TimelapseRenderer } from '@/media/render/renderer';
import type { FrameStore } from '@/media/storage/frame-store';

/** One frame isn't a timelapse. */
export const fewestFrames = 2;

export type Job =
  | { state: 'waiting' }
  | { state: 'rendering'; progress: number }
  | { state: 'failed'; problem: RenderProblem };

type Options = {
  ownerId: string;
  store: FrameStore;
  renderer: TimelapseRenderer;
  findSession: (sessionId: string) => Promise<Session | null>;
  /** Called once a clip is safely in this browser. */
  onSaved: () => Promise<void>;
};

function problemOf(error: unknown): RenderProblem {
  if (error instanceof RenderError) return error.problem;
  // Saving the clip, not making it, is what runs out of room.
  return error instanceof DOMException && error.name === 'QuotaExceededError'
    ? 'storage-full'
    : 'failed';
}

export function createRenderQueue({ ownerId, store, renderer, findSession, onSaved }: Options) {
  let jobs: ReadonlyMap<string, Job> = new Map();
  const listeners = new Set<() => void>();
  const running = new Map<string, AbortController>();
  let queue = Promise.resolve();

  function set(sessionId: string, job: Job | null) {
    const next = new Map(jobs);
    if (job) next.set(sessionId, job);
    else next.delete(sessionId);
    jobs = next;
    for (const listener of listeners) listener();
  }

  async function render(sessionId: string, signal: AbortSignal) {
    const capture = await store.find(sessionId);
    const old = (await store.renders()).find((one) => one.sessionId === sessionId && one.times);
    if (old?.asRecorded || !capture || capture.frameCount < fewestFrames) return;
    // One from before clips kept their shape is made again only if it has the wrong one.
    if (old && (await renderer.recordedShape({ sessionId, ownerId })) === old.aspectRatio) {
      await store.saveRender({ ...old, asRecorded: true });
      await onSaved();
      return;
    }

    set(sessionId, { state: 'rendering', progress: 0 });
    const clip = await renderer.makeClip(
      { sessionId, ownerId },
      {
        signal,
        onProgress: (progress) => {
          if (!signal.aborted) set(sessionId, { state: 'rendering', progress });
        },
      },
    );
    await store.saveRender({
      ...clip,
      id: crypto.randomUUID(),
      sessionId,
      createdAt: Date.now(),
      asRecorded: true,
    });
    if (old && capture.edit) {
      await store.setEdit(sessionId, reshaped(capture.edit, old.aspectRatio, clip.aspectRatio));
    }
    await onSaved();
  }

  /** Makes a session's clip, if it has footage and no clip yet, or one of the wrong shape. */
  function make(sessionId: string) {
    if (running.has(sessionId)) return;
    const controller = new AbortController();
    const { signal } = controller;
    // Asked again each time, because it can change while waiting.
    const cancelled = () => signal.aborted;
    running.set(sessionId, controller);
    set(sessionId, { state: 'waiting' });

    queue = queue.then(async () => {
      try {
        if (cancelled()) return;
        await navigator.locks.request(`intent:render:${sessionId}`, () =>
          render(sessionId, signal),
        );
        if (!cancelled()) set(sessionId, null);
      } catch (error) {
        if (cancelled()) return;
        set(sessionId, { state: 'failed', problem: problemOf(error) });
      } finally {
        if (running.get(sessionId) === controller) running.delete(sessionId);
      }
    });
  }

  return {
    getState: () => jobs,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    make,
    /** For a session that has just ended, unless it was discarded. */
    async autoRender(sessionId: string) {
      const session = await findSession(sessionId).catch(() => null);
      if (session && isFinished(session.status)) make(sessionId);
    },
    cancel(sessionId: string) {
      running.get(sessionId)?.abort();
      running.delete(sessionId);
      set(sessionId, null);
    },
  };
}

export type RenderQueue = ReturnType<typeof createRenderQueue>;
