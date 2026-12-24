import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import {
  firstIntervalMs,
  frameCeiling,
  gapBefore,
  thinned,
  type Gap,
} from '@/domain/capture/capture';
import type { Edit } from '@/domain/timelapse/edit';
import type { AspectRatio } from '@/domain/timelapse/timelapse';

/**
 * `recording` while the camera should be on, so finding one like that with no tab recording means
 * it was interrupted. `paused` and `stopped` mean it was turned off on purpose.
 */
export type CaptureStatus = 'recording' | 'paused' | 'stopped';

export type Capture = {
  sessionId: string;
  ownerId: string;
  status: CaptureStatus;
  intervalMs: number;
  frameCount: number;
  nextSeq: number;
  createdAt: number;
  lastFrameAt: number | null;
  /** Set when the camera is turned off on purpose, so that the wait isn't counted as a gap. */
  resting: boolean;
  gaps: Gap[];
  /** How its clip has been changed in the studio. The clip itself stays as it was made. */
  edit?: Edit;
};

export type Frame = { sessionId: string; seq: number; capturedAt: number; image: Blob };

/** A session's unedited clip. Its details also go to the account, but the file stays here. */
export type Render = {
  id: string;
  sessionId: string;
  ownerId: string;
  createdAt: number;
  video: Blob;
  width: number;
  height: number;
  fps: number;
  durationMs: number;
  mimeType: string;
  aspectRatio: AspectRatio;
  /** When each frame was taken. Missing from clips made before the studio could edit them. */
  times?: number[];
  poster?: Blob;
  /** Whether its shape is the one it was recorded in. Clips used to be 16:9 whatever that was. */
  asRecorded?: boolean;
};

interface Schema extends DBSchema {
  captures: { key: string; value: Capture; indexes: { ownerId: string } };
  frames: { key: [string, number]; value: Frame };
  renders: { key: string; value: Render; indexes: { sessionId: string; ownerId: string } };
}

/**
 * The recordings in this browser that belong to one account. Another account sharing the browser
 * profile can't see or change them through it.
 */
export interface FrameStore {
  find: (sessionId: string) => Promise<Capture | null>;
  list: () => Promise<Capture[]>;
  /** Marks a recording as running, creating it first if this is its start. */
  open: (sessionId: string, at: number) => Promise<Capture>;
  /** Saves a frame, thinning the older ones if that reaches the ceiling. */
  add: (sessionId: string, image: Blob, capturedAt: number) => Promise<Capture>;
  setStatus: (sessionId: string, status: CaptureStatus) => Promise<void>;
  /** Records that frames are missing from the last one until `at`, if that is long enough. */
  noteGap: (sessionId: string, at: number) => Promise<void>;
  /** The kept frames' numbers, in order. */
  frameKeys: (sessionId: string) => Promise<number[]>;
  frame: (sessionId: string, seq: number) => Promise<Frame | null>;
  setEdit: (sessionId: string, edit: Edit) => Promise<void>;
  /** Deletes a session's frames to free space. Its clip is kept. */
  removeFrames: (sessionId: string) => Promise<void>;
  /** Saves a clip in place of any earlier one, unless its recording has been deleted meanwhile. */
  saveRender: (render: Omit<Render, 'ownerId'>) => Promise<void>;
  /** This account's clips, newest first. */
  renders: () => Promise<Render[]>;
  /** How much room a session's frames take. */
  frameBytes: (sessionId: string) => Promise<number>;
  /** Deletes a session's frames, clip and edits. */
  remove: (sessionId: string) => Promise<void>;
  removeAll: () => Promise<void>;
}

const open = () =>
  openDB<Schema>('intent-media', 2, {
    upgrade(database, oldVersion) {
      if (oldVersion < 1) {
        database
          .createObjectStore('captures', { keyPath: 'sessionId' })
          .createIndex('ownerId', 'ownerId');
        database.createObjectStore('frames', { keyPath: ['sessionId', 'seq'] });
      }
      const renders = database.createObjectStore('renders', { keyPath: 'id' });
      renders.createIndex('sessionId', 'sessionId');
      renders.createIndex('ownerId', 'ownerId');
    },
    // A newer version of the app in another tab must not be held up by this one.
    blocking(_current, _next, event) {
      (event.target as IDBDatabase).close();
    },
  });

const framesOf = (sessionId: string) =>
  IDBKeyRange.bound([sessionId, 0], [sessionId, Number.MAX_SAFE_INTEGER]);

export function createFrameStore(ownerId: string, { ceiling = frameCeiling } = {}): FrameStore {
  let connection: Promise<IDBPDatabase<Schema>> | null = null;
  const database = () => (connection ??= open());

  const find = async (sessionId: string) => {
    const capture = await (await database()).get('captures', sessionId);
    return capture?.ownerId === ownerId ? capture : null;
  };

  /** Reads and rewrites a recording in one transaction, if it is this account's. */
  async function change(sessionId: string, next: (capture: Capture) => Capture) {
    const transaction = (await database()).transaction('captures', 'readwrite');
    const capture = await transaction.store.get(sessionId);
    if (capture?.ownerId === ownerId) await transaction.store.put(next(capture));
    await transaction.done;
  }

  const withGap = (capture: Capture, at: number): Capture => {
    const gap =
      capture.lastFrameAt === null || capture.resting
        ? null
        : gapBefore(capture.lastFrameAt, at, capture.intervalMs);
    return gap ? { ...capture, gaps: [...capture.gaps, gap] } : capture;
  };

  async function remove(sessionId: string) {
    const transaction = (await database()).transaction(
      ['captures', 'frames', 'renders'],
      'readwrite',
    );
    const captures = transaction.objectStore('captures');
    if ((await captures.get(sessionId))?.ownerId === ownerId) {
      await captures.delete(sessionId);
      await transaction.objectStore('frames').delete(framesOf(sessionId));
      const renders = transaction.objectStore('renders');
      for (const id of await renders.index('sessionId').getAllKeys(sessionId)) {
        await renders.delete(id);
      }
    }
    await transaction.done;
  }

  const list = async () => (await database()).getAllFromIndex('captures', 'ownerId', ownerId);

  return {
    find,
    list,
    remove,

    async open(sessionId, at) {
      const transaction = (await database()).transaction('captures', 'readwrite');
      const existing = await transaction.store.get(sessionId);
      if (existing && existing.ownerId !== ownerId) {
        throw new Error('This recording belongs to another account.');
      }
      const capture: Capture = existing
        ? { ...existing, status: 'recording' }
        : {
            sessionId,
            ownerId,
            status: 'recording',
            intervalMs: firstIntervalMs,
            frameCount: 0,
            nextSeq: 0,
            createdAt: at,
            lastFrameAt: null,
            resting: false,
            gaps: [],
          };
      await transaction.store.put(capture);
      await transaction.done;
      return capture;
    },

    // One transaction for the frame, the count and any thinning, so a crash leaves them agreeing.
    async add(sessionId, image, capturedAt) {
      const transaction = (await database()).transaction(['captures', 'frames'], 'readwrite');
      const captures = transaction.objectStore('captures');
      const frames = transaction.objectStore('frames');
      const found = await captures.get(sessionId);
      if (found?.ownerId !== ownerId) throw new Error('There is no such recording.');

      await frames.put({ sessionId, seq: found.nextSeq, capturedAt, image });
      let capture: Capture = {
        ...withGap(found, capturedAt),
        frameCount: found.frameCount + 1,
        nextSeq: found.nextSeq + 1,
        lastFrameAt: capturedAt,
        resting: false,
      };
      if (capture.frameCount >= ceiling) {
        const removed = thinned(await frames.getAllKeys(framesOf(sessionId)));
        for (const key of removed) await frames.delete(key);
        capture = {
          ...capture,
          frameCount: capture.frameCount - removed.length,
          intervalMs: capture.intervalMs * 2,
        };
      }
      await captures.put(capture);
      await transaction.done;
      return capture;
    },

    setStatus: (sessionId, status) =>
      change(sessionId, (capture) => ({
        ...capture,
        status,
        resting: capture.resting || status !== 'recording',
      })),

    noteGap: (sessionId, at) =>
      // Resting afterwards, so that the same wait isn't counted again by the next frame.
      change(sessionId, (capture) => ({ ...withGap(capture, at), resting: true })),

    setEdit: (sessionId, edit) => change(sessionId, (capture) => ({ ...capture, edit })),

    async frameKeys(sessionId) {
      if (!(await find(sessionId))) return [];
      const keys = await (await database()).getAllKeys('frames', framesOf(sessionId));
      return keys.map(([, seq]) => seq);
    },

    async frame(sessionId, seq) {
      if (!(await find(sessionId))) return null;
      return (await (await database()).get('frames', [sessionId, seq])) ?? null;
    },

    async removeFrames(sessionId) {
      const transaction = (await database()).transaction(['captures', 'frames'], 'readwrite');
      const captures = transaction.objectStore('captures');
      const capture = await captures.get(sessionId);
      if (capture?.ownerId === ownerId) {
        await transaction.objectStore('frames').delete(framesOf(sessionId));
        await captures.put({ ...capture, status: 'stopped', frameCount: 0 });
      }
      await transaction.done;
    },

    async saveRender(render) {
      const transaction = (await database()).transaction(['captures', 'renders'], 'readwrite');
      const capture = await transaction.objectStore('captures').get(render.sessionId);
      if (capture?.ownerId !== ownerId) throw new Error('There is no such recording.');
      const renders = transaction.objectStore('renders');
      for (const id of await renders.index('sessionId').getAllKeys(render.sessionId)) {
        await renders.delete(id);
      }
      await renders.put({ ...render, ownerId });
      await transaction.done;
    },

    async renders() {
      const all = await (await database()).getAllFromIndex('renders', 'ownerId', ownerId);
      return all.sort((a, b) => b.createdAt - a.createdAt);
    },

    async frameBytes(sessionId) {
      if (!(await find(sessionId))) return 0;
      const transaction = (await database()).transaction('frames');
      let total = 0;
      // One at a time, so that thousands of frames are never all in memory.
      for await (const cursor of transaction.store.iterate(framesOf(sessionId))) {
        total += cursor.value.image.size;
      }
      return total;
    },

    async removeAll() {
      for (const { sessionId } of await list()) await remove(sessionId);
    },
  };
}
