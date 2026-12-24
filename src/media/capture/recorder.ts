/**
 * Keeps the camera in step with the running focus session. The camera only comes on when asked,
 * goes off when the session is paused or ends, and every change is made one at a time.
 */
import type { Capture, FrameStore } from '../storage/frame-store';
import {
  CaptureError,
  type EndReason,
  type FrameSource,
  type RunningSource,
  type StartProblem,
} from './frame-source';

export type RecordedSession = { id: string; status: 'ACTIVE' | 'PAUSED' };

export type Phase =
  /** Not recording, and nobody has asked to. */
  | 'off'
  | 'starting'
  | 'recording'
  /** The session is paused, so the camera is off. */
  | 'paused'
  /** Turned off with the pause, and waiting to be asked on again, such as after a reload. */
  | 'waiting'
  /** The tab closed or crashed while recording. */
  | 'interrupted'
  | 'disconnected'
  | 'storage-full'
  | 'failed'
  /** Another tab has the camera. */
  | 'elsewhere';

export type RecorderState = {
  sessionId: string | null;
  phase: Phase;
  /** Why the last try to turn the camera on didn't work. */
  problem: StartProblem | null;
  frameCount: number;
  lastFrameAt: number | null;
  stream: MediaStream | null;
};

export const idle: RecorderState = {
  sessionId: null,
  phase: 'off',
  problem: null,
  frameCount: 0,
  lastFrameAt: null,
  stream: null,
};

type Options = {
  store: FrameStore;
  source: FrameSource;
  now?: () => number;
  /** Called once the first frame of a session is safely saved. */
  onFirstFrame?: (sessionId: string) => void;
  /** Called once a followed session has ended and its recording here is closed. */
  onSessionEnd?: (sessionId: string) => void;
};

const broken: readonly Phase[] = ['disconnected', 'storage-full', 'failed'];

export function createRecorder({
  store,
  source,
  now = Date.now,
  onFirstFrame,
  onSessionEnd,
}: Options) {
  let state = idle;
  let target: RecordedSession | null = null;
  /** The session last looked at, so that its recording can be closed when it ends. */
  let followed: string | null = null;
  let running: { sessionId: string; handle: RunningSource } | null = null;
  /** A session this tab turned the camera off for, to turn it back on when resumed. */
  let resumeHere: string | null = null;
  /** A session asked to be recorded from its start, until it can be. */
  let recordNext: string | null = null;
  const announced = new Set<string>();
  const listeners = new Set<() => void>();
  let queue = Promise.resolve();

  function set(changes: Partial<RecorderState>) {
    state = { ...state, ...changes };
    for (const listener of listeners) listener();
  }

  /** Runs after whatever is already happening, so that a pause can't overtake a start. */
  function enqueue(task: () => Promise<void>) {
    queue = queue.then(task).catch(() => {
      set({ phase: 'failed', stream: null });
    });
    return queue;
  }

  const seen = (capture: Capture | null) => ({
    frameCount: capture?.frameCount ?? 0,
    lastFrameAt: capture?.lastFrameAt ?? null,
  });

  async function halt(status: 'paused' | 'stopped') {
    if (!running) return;
    const { sessionId, handle } = running;
    running = null;
    await handle.stop();
    await store.setStatus(sessionId, status);
    set({ stream: null });
  }

  async function turnOn(sessionId: string) {
    const before = state.phase === 'paused' ? 'waiting' : state.phase;
    set({ phase: 'starting', problem: null });
    try {
      const handle = await source.start(sessionId, {
        onFrame: (capture) => {
          if (state.sessionId !== capture.sessionId) return;
          set(seen(capture));
          if (!announced.has(sessionId)) {
            announced.add(sessionId);
            onFirstFrame?.(sessionId);
          }
        },
        onEnd: (reason: EndReason) => {
          void enqueue(() => {
            if (running?.sessionId === sessionId) {
              running = null;
              set({ phase: reason, stream: null });
            }
            return Promise.resolve();
          });
        },
      });
      running = { sessionId, handle };
      set({ phase: 'recording', stream: handle.stream });
    } catch (error) {
      const problem = error instanceof CaptureError ? error.problem : 'failed';
      set({ phase: problem === 'elsewhere' ? 'elsewhere' : before, problem });
    }
  }

  /**
   * Closes the recording of a session that has ended while the camera was already off. False if
   * another tab still has it.
   */
  async function close(sessionId: string) {
    const capture = await store.find(sessionId);
    if (!capture || capture.status === 'stopped') return true;
    if (await source.isBusy()) return false;
    // An interrupted session ends at its last frame, so nothing is missing from it.
    if (broken.includes(state.phase)) await store.noteGap(sessionId, now());
    await store.setStatus(sessionId, 'stopped');
    return true;
  }

  async function reconcile() {
    const wanted = target;
    let halted: string | null = null;
    if (running && (running.sessionId !== wanted?.id || wanted.status !== 'ACTIVE')) {
      halted = running.sessionId;
      const pausing = halted === wanted?.id;
      resumeHere = pausing ? halted : null;
      await halt(pausing ? 'paused' : 'stopped');
    }
    if (followed !== null && followed !== wanted?.id) {
      // The lock this tab has just let go of isn't asked about.
      if (followed === halted || (await close(followed))) onSessionEnd?.(followed);
      followed = null;
    }
    if (!wanted) {
      resumeHere = null;
      set(idle);
      return;
    }
    followed = wanted.id;
    if (state.sessionId !== wanted.id) set({ ...idle, sessionId: wanted.id });
    if (running) return;
    if (recordNext === wanted.id) {
      recordNext = null;
      if (wanted.status === 'ACTIVE') {
        await turnOn(wanted.id);
        return;
      }
    }

    const capture = await store.find(wanted.id);
    set(seen(capture));
    if (!capture || capture.status === 'stopped') {
      set({ phase: 'off' });
      return;
    }
    // Not asked of a lock this tab has only just let go of.
    if (halted !== wanted.id && (await source.isBusy())) {
      set({ phase: 'elsewhere' });
      return;
    }
    if (wanted.status === 'PAUSED') {
      if (capture.status === 'recording') {
        await store.noteGap(wanted.id, now());
        await store.setStatus(wanted.id, 'paused');
      }
      set({ phase: 'paused' });
    } else if (capture.status === 'paused') {
      if (resumeHere === wanted.id) {
        resumeHere = null;
        set({ phase: 'paused' });
        await turnOn(wanted.id);
      } else set({ phase: 'waiting' });
    } else if (!broken.includes(state.phase)) {
      set({ phase: 'interrupted' });
    }
  }

  return {
    getState: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Follows the running session, or `null` when there is none. */
    sync(session: RecordedSession | null) {
      target = session;
      return enqueue(reconcile);
    },
    /** Turns the camera on as soon as this new session is followed, as asked when starting it. */
    recordWhenStarted(sessionId: string) {
      recordNext = sessionId;
      return enqueue(reconcile);
    },
    /** Turns the camera on, because the person asked. */
    record() {
      return enqueue(async () => {
        if (target?.status === 'ACTIVE' && !running) await turnOn(target.id);
      });
    },
    /** Turns the camera off for the rest of the session. Saved frames are kept. */
    turnOff() {
      return enqueue(async () => {
        resumeHere = null;
        if (running) await halt('stopped');
        else if (target) await close(target.id);
        set({ phase: 'off', problem: null });
      });
    },
    /** Deletes a session's frames from this browser. */
    remove(sessionId: string) {
      return enqueue(async () => {
        if (running?.sessionId === sessionId) await halt('stopped');
        await store.remove(sessionId);
        if (state.sessionId === sessionId) set({ ...idle, sessionId });
      });
    },
    /** Turns the camera off when the app is left, without giving up on recording. */
    release() {
      return enqueue(() => halt('paused'));
    },
  };
}

export type Recorder = ReturnType<typeof createRecorder>;
