// Media benchmarks. See README.md beside this file.
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs, promisify } from 'node:util';
import { launch, type Chrome } from './chrome.ts';
import { serve } from './server.ts';
import { growthPerHour, summariseCapture, type Sample } from './stats.ts';
import type {
  CaptureMethod,
  CaptureOptions,
  Progress,
  RenderEngine,
  RenderOptions,
  RenderResult,
} from './web/protocol.ts';

const exec = promisify(execFile);
const results = join(import.meta.dirname, 'results');

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    method: { type: 'string', default: 'frames,recorder' },
    height: { type: 'string', default: '720,1080' },
    visibility: { type: 'string', default: 'visible,hidden,minimised' },
    minutes: { type: 'string', default: '30' },
    camera: { type: 'string', default: 'fake' },
    engine: { type: 'string', default: 'webcodecs,ffmpeg-st,ffmpeg-mt' },
    frames: { type: 'string', default: '1800' },
    repeat: { type: 'string', default: '1' },
    parallel: { type: 'boolean', default: false },
  },
});

const list = (text: string) => text.split(',');
const camera = values.camera === 'real' ? 'real' : 'fake';
const size = (height: number) => ({ width: (height * 16) / 9, height });
const round = (value: number, places = 1) => Number(value.toFixed(places));

type Visibility = 'visible' | 'hidden' | 'minimised';

async function withChrome<T>(
  url: string,
  position: number,
  task: (chrome: Chrome, profile: string) => Promise<T>,
  ignoreOcclusion = false,
): Promise<T> {
  const profile = await mkdtemp(join(tmpdir(), 'media-benchmark-'));
  const chrome = await launch({ url, profile, camera, position, ignoreOcclusion });
  try {
    return await task(chrome, profile);
  } finally {
    await chrome.kill();
    await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
}

async function progressOf(id: string): Promise<Progress[]> {
  const text = await readFile(join(results, id, 'progress.jsonl'), 'utf8').catch(() => '');
  return text
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line) as Progress);
}

const call = (name: string, ...args: unknown[]) =>
  `window.benchmark.${name}(${args.map((arg) => JSON.stringify(arg)).join(',')})`;

/** Frame count and the longest gap between frames inside a recorded file. */
async function probeRecording(path: string) {
  const { stdout } = await exec(
    'ffprobe',
    [
      '-v',
      'error',
      '-select_streams',
      'v',
      '-show_entries',
      'packet=pts_time',
      '-of',
      'csv=p=0',
      path,
    ],
    { maxBuffer: 1 << 28 },
  );
  const times = stdout.split('\n').map(parseFloat).filter(Number.isFinite);
  let longestGapS = 0;
  for (let index = 1; index < times.length; index += 1) {
    longestGapS = Math.max(longestGapS, (times[index] ?? 0) - (times[index - 1] ?? 0));
  }
  return { frames: times.length, durationS: times.at(-1) ?? 0, longestGapS };
}

async function capture(
  url: string,
  options: CaptureOptions,
  visibility: Visibility,
  minutes: number,
  position: number,
) {
  const id = `capture-${options.method}-${String(options.height)}-${visibility}-${String(Date.now())}`;
  return withChrome(
    url,
    position,
    async (chrome) => {
      await chrome.evaluate(call('start', id, options));
      const startedAt = Date.now();
      if (visibility !== 'visible') await chrome.conceal(visibility);

      const memory: { atMs: number; value: number }[] = [];
      const end = startedAt + minutes * 60_000;
      while (Date.now() < end) {
        await sleep(Math.min(30_000, end - Date.now()));
        memory.push({ atMs: Date.now() - startedAt, value: await chrome.memoryMB() });
      }
      const elapsedMs = Date.now() - startedAt;
      const seen = await progressOf(id);
      await chrome.evaluate(call('stop'));

      if (seen.length === 0) throw new Error(`The page reported nothing for ${id}`);

      const errors = seen.flatMap((event) => (event.kind === 'error' ? [event.message] : []));
      const start = seen.find((event) => event.kind === 'start');
      const samples: Sample[] = seen.flatMap((event) =>
        event.kind === 'sample' ? [event.sample] : [],
      );
      const chunks = seen.flatMap((event) => (event.kind === 'chunk' ? [event.chunk] : []));
      // What the page said it was, which is not always what was asked for.
      const states = [...new Set(seen.slice(2).map((event) => event.visibility))];
      // The first minute is start-up, so it is left out of the trend.
      const settled = memory.filter((reading) => reading.atMs >= 60_000);
      return {
        id,
        ...options,
        asked: visibility,
        reported: states.join('+'),
        minutes,
        camera,
        settings: start?.kind === 'start' ? start.settings : null,
        errors,
        memoryMB: {
          last: Math.round(memory.at(-1)?.value ?? 0),
          growthPerHour: Math.round(growthPerHour(settled)),
          readings: memory.map((reading) => Math.round(reading.value)),
        },
        ...(options.method === 'frames'
          ? { frames: summariseCapture(samples, elapsedMs) }
          : {
              recording: await probeRecording(join(results, id, 'recording.webm')),
              elapsedS: elapsedMs / 1000,
              megabytesPerHour: Math.round(
                (chunks.reduce((total, chunk) => total + chunk.bytes, 0) / elapsedMs) * 3.6,
              ),
            }),
      };
    },
    visibility === 'visible',
  );
}

async function crash(url: string, options: CaptureOptions, seconds: number) {
  const id = `crash-${options.method}-${String(options.height)}-${String(Date.now())}`;
  const profile = await mkdtemp(join(tmpdir(), 'media-benchmark-'));
  try {
    const chrome = await launch({ url, profile, camera });
    await chrome.evaluate(call('start', id, options));
    await sleep(seconds * 1000);
    const killedAt = Date.now();
    await chrome.kill();
    const again = await launch({ url, profile, camera });
    const found = (await again.evaluate(call('recover', id))) as Record<
      'frames' | 'chunks',
      { count: number; lastSavedAt: number | null }
    >;
    await again.kill();
    const kept = options.method === 'frames' ? found.frames : found.chunks;
    return {
      id,
      ...options,
      seconds,
      recovered: kept.count,
      /** How much of the end is gone. */
      // A save can land while the processes are still ending, hence the floor.
      lostSeconds:
        kept.lastSavedAt === null
          ? seconds
          : Math.max(0, round((killedAt - kept.lastSavedAt) / 1000, 2)),
    };
  } finally {
    await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
}

/** How close the video is to the frames it was made from. 1 is identical. */
async function similarity(id: string): Promise<number> {
  const { stderr } = await exec('ffmpeg', [
    ...['-hide_banner', '-i', join(results, id, 'render.mp4')],
    ...['-framerate', '3', '-i', join(results, id, 'source-%04d.jpg')],
    '-lavfi',
    '[0:v]select=not(mod(n\\,10)),settb=1/3,setpts=N[a];[1:v]settb=1/3,setpts=N[b];[a][b]ssim',
    ...['-f', 'null', '-'],
  ]);
  return Number(/All:([\d.]+)/.exec(stderr)?.[1] ?? 0);
}

async function renderOnce(url: string, options: RenderOptions) {
  const id = `render-${options.engine}-${String(options.height)}-${String(Date.now())}`;
  // A covered window counts as hidden, where Chrome puts off encoding pictures on the page.
  return withChrome(
    url,
    0,
    async (chrome) => {
      let peakMB = 0;
      const task = { done: false };
      const work = chrome.evaluate(call('render', id, options)).finally(() => {
        task.done = true;
      });
      const watch = (async () => {
        while (!task.done) {
          peakMB = Math.max(peakMB, await chrome.memoryMB());
          await sleep(1000);
        }
      })();
      const result = (await work) as RenderResult;
      await watch;
      const { stdout } = await exec('ffprobe', [
        ...['-v', 'error', '-select_streams', 'v', '-count_packets', '-show_entries'],
        ...['stream=codec_name,width,height,nb_read_packets:format=duration', '-of', 'json'],
        join(results, id, 'render.mp4'),
      ]);
      return {
        id,
        ...options,
        seconds: round(result.seconds),
        loadSeconds: round(result.loadSeconds, 2),
        megabytes: round(result.bytes / 1024 / 1024),
        averageSourceKB: Math.round(result.averageSourceKB),
        similarity: round(await similarity(id), 4),
        peakMemoryMB: Math.round(peakMB),
        file: JSON.parse(stdout) as unknown,
      };
    },
    true,
  );
}

async function main() {
  const task = positionals[0];
  await mkdir(results, { recursive: true });
  const server = await serve(results);
  const output: unknown[] = [];
  const keep = async (result: unknown) => {
    output.push(result);
    console.log(JSON.stringify(result));
    await writeFile(
      join(results, `${task ?? 'none'}-latest.json`),
      JSON.stringify(output, null, 2),
    );
  };

  try {
    const captures = list(values.method).flatMap((method) =>
      list(values.height).map((height) => ({
        method: method as CaptureMethod,
        ...size(Number(height)),
        // The recorder keeps every frame it is given, so it is asked for fewer.
        frameRate: method === 'recorder' ? 5 : 30,
      })),
    );
    if (task === 'capture') {
      const runs = captures.flatMap((options) =>
        list(values.visibility).map((visibility) => ({ options, visibility })),
      );
      const start = (index: number) => {
        const { options, visibility } = runs[index] ?? {};
        if (!options) throw new Error('No such run');
        return capture(
          server.url,
          options,
          visibility as Visibility,
          Number(values.minutes),
          index,
        ).then(keep);
      };
      // A real camera can't be relied on to serve several browsers at once.
      if (values.parallel && camera === 'fake') {
        // One failed run must not cut the others short.
        const settled = await Promise.allSettled(runs.map((_, index) => start(index)));
        for (const outcome of settled) {
          if (outcome.status === 'rejected') {
            console.error(outcome.reason);
            process.exitCode = 1;
          }
        }
      } else for (const index of runs.keys()) await start(index);
    } else if (task === 'crash') {
      for (const options of captures) {
        for (let attempt = 0; attempt < Number(values.repeat); attempt += 1) {
          await keep(await crash(server.url, options, 20));
        }
      }
    } else if (task === 'render') {
      for (const height of list(values.height).map(Number)) {
        for (const engine of list(values.engine)) {
          for (let attempt = 0; attempt < Number(values.repeat); attempt += 1) {
            const options: RenderOptions = {
              engine: engine as RenderEngine,
              ...size(height),
              frames: Number(values.frames),
              fps: 30,
              bitrate: height >= 1080 ? 8_000_000 : 4_000_000,
            };
            // An engine that can't finish is a result too.
            await renderOnce(server.url, options).then(keep, (error: unknown) =>
              keep({ ...options, failed: String(error) }),
            );
          }
        }
      }
    } else {
      throw new Error('Say what to run: capture, crash or render');
    }
  } finally {
    server.close();
  }
}

await main();
