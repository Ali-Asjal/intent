// Starts the installed Chrome with its own profile and drives it over the DevTools protocol.
// Automation libraries are avoided: they switch off the background throttling being measured.
import { execFile, spawn } from 'node:child_process';
import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';

const run = promisify(execFile);

const chromePath =
  process.env.CHROME_PATH ?? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

export interface Chrome {
  /** Evaluates an expression in the benchmark page and waits for its promise. */
  evaluate: (expression: string) => Promise<unknown>;
  /** Covers the page with another tab, or minimises its window. */
  conceal: (how: 'hidden' | 'minimised') => Promise<void>;
  /** Private memory of all this Chrome's processes. */
  memoryMB: () => Promise<number>;
  /** Ends every process at once, as a crash would. */
  kill: () => Promise<void>;
}

interface Reply {
  id?: number;
  result?: Record<string, unknown>;
  error?: { message: string };
}

async function connect(endpoint: string) {
  const socket = new WebSocket(endpoint);
  await new Promise((open, fail) => {
    socket.onopen = open;
    socket.onerror = fail;
  });
  const waiting = new Map<number, (reply: Reply) => void>();
  // A closed or crashed browser must fail the run, not leave it waiting.
  socket.onclose = () => {
    for (const settle of waiting.values()) settle({ error: { message: 'Chrome closed' } });
  };
  let next = 0;
  socket.onmessage = (event) => {
    const reply = JSON.parse(String(event.data)) as Reply;
    if (reply.id !== undefined) waiting.get(reply.id)?.(reply);
  };
  return (method: string, params: object = {}, sessionId?: string) =>
    new Promise<Record<string, unknown>>((resolve, reject) => {
      const id = ++next;
      if (socket.readyState !== WebSocket.OPEN) {
        reject(new Error(`${method}: Chrome closed`));
        return;
      }
      waiting.set(id, (reply) => {
        waiting.delete(id);
        if (reply.error) reject(new Error(`${method}: ${reply.error.message}`));
        else resolve(reply.result ?? {});
      });
      socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
}

async function endpointOf(profile: string): Promise<string> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      const [port, path] = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split(
        '\n',
      );
      if (port && path) return `ws://127.0.0.1:${port}${path}`;
    } catch {
      // Not written yet.
    }
    await sleep(200);
  }
  throw new Error('Chrome did not start');
}

export async function launch(options: {
  url: string;
  profile: string;
  camera: 'fake' | 'real';
  position?: number;
  /** Stops other windows on the desktop from turning a visible run into a hidden one. */
  ignoreOcclusion?: boolean;
}): Promise<Chrome> {
  await rm(join(options.profile, 'DevToolsActivePort'), { force: true });
  // Side by side: a covered window counts as hidden.
  const position = options.position ?? 0;
  const column = position % 4;
  const row = Math.floor(position / 4);
  const child = spawn(
    chromePath,
    [
      `--user-data-dir=${options.profile}`,
      '--remote-debugging-port=0',
      '--no-first-run',
      '--no-default-browser-check',
      // Grants the camera without a prompt, to this throwaway profile only.
      '--use-fake-ui-for-media-stream',
      ...(options.camera === 'fake'
        ? [
            '--use-fake-device-for-media-stream',
            // Chrome's separate capture process crashes on the fake camera on Windows.
            '--enable-features=RunVideoCaptureServiceInBrowserProcess',
          ]
        : []),
      ...(options.ignoreOcclusion ? ['--disable-features=CalculateNativeWinOcclusion'] : []),
      `--window-position=${String(column * 420)},${String(row * 340)}`,
      '--window-size=420,340',
      options.url,
    ],
    { stdio: 'ignore' },
  );
  const send = await connect(await endpointOf(options.profile));

  let targetId: string | undefined;
  while (!targetId) {
    const { targetInfos } = (await send('Target.getTargets')) as {
      targetInfos: { targetId: string; url: string }[];
    };
    targetId = targetInfos.find((target) => target.url === options.url)?.targetId;
    if (!targetId) await sleep(100);
  }
  const { sessionId } = (await send('Target.attachToTarget', { targetId, flatten: true })) as {
    sessionId: string;
  };

  const evaluate = async (expression: string) => {
    const reply = (await send(
      'Runtime.evaluate',
      { expression, awaitPromise: true, returnByValue: true },
      sessionId,
    )) as {
      result: { value?: unknown };
      exceptionDetails?: { exception?: { description?: string } };
    };
    if (reply.exceptionDetails) {
      throw new Error(reply.exceptionDetails.exception?.description ?? 'The page threw');
    }
    return reply.result.value;
  };

  // Until the page has loaded, there may be nothing to evaluate in.
  while ((await evaluate('typeof window.benchmark').catch(() => null)) !== 'object') {
    await sleep(100);
  }

  return {
    evaluate,
    async conceal(how) {
      if (how === 'hidden') {
        await send('Target.createTarget', { url: 'about:blank' });
        return;
      }
      const { windowId } = await send('Browser.getWindowForTarget', { targetId });
      await send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'minimized' } });
    },
    async memoryMB() {
      const filter = options.profile.replaceAll("'", "''");
      const { stdout } = await run('powershell', [
        '-NoProfile',
        '-Command',
        `(Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -like '*${filter}*' } | Measure-Object PrivatePageCount -Sum).Sum`,
      ]);
      return Number(stdout.trim()) / 1024 / 1024;
    },
    async kill() {
      // Only the process this started, and its children.
      if (child.pid)
        await run('taskkill', ['/PID', String(child.pid), '/T', '/F']).catch(() => null);
      await sleep(1000);
    },
  };
}
