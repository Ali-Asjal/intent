// Writes the source frames to disk from a worker, as capture does. Making 1080p frames on the
// page instead fails after about 500 MiB of them.
import { openDatabase, put } from './db.ts';
import { makeFrames } from './source-frames.ts';

export type WorkerSource = { run: string; count: number; width: number; height: number };
export type WorkerSourced = { bytes: number } | { error: string };

const scope = self as unknown as {
  onmessage: (event: MessageEvent<WorkerSource>) => void;
  postMessage: (message: WorkerSourced) => void;
};

async function write({ run, count, width, height }: WorkerSource): Promise<number> {
  const database = await openDatabase();
  let bytes = 0;
  await makeFrames(count, width, height, async (index, data) => {
    bytes += data.size;
    await put(database, 'frames', { run, index, savedAt: Date.now(), data });
  });
  return bytes;
}

scope.onmessage = (event) => {
  write(event.data).then(
    (bytes) => {
      scope.postMessage({ bytes });
    },
    (error: unknown) => {
      scope.postMessage({ error: String(error) });
    },
  );
};
