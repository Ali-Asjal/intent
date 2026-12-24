// Serves the benchmark page to this computer only. TypeScript is stripped as it is served, so
// there is no build step.
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { stripTypeScriptTypes } from 'node:module';
import type { AddressInfo } from 'node:net';
import { extname, join, resolve, sep } from 'node:path';

const root = import.meta.dirname;
const modules = resolve(root, '../../node_modules');

const libraries: Record<string, string> = {
  mediabunny: '/lib/mediabunny/dist/bundles/mediabunny.mjs',
  '@ffmpeg/ffmpeg': '/lib/@ffmpeg/ffmpeg/dist/esm/index.js',
};

const types: Record<string, string> = {
  '.ts': 'text/javascript',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.wasm': 'application/wasm',
};

const page =
  '<!doctype html><title>Media benchmark</title><script type="module" src="/web/main.ts"></script>';

/** Keeps a requested path inside its folder. */
function inside(folder: string, path: string): string {
  const full = resolve(folder, `.${path}`);
  if (!full.startsWith(folder + sep)) throw new Error('Outside the folder');
  return full;
}

async function body(request: IncomingMessage): Promise<Buffer> {
  const parts: Buffer[] = [];
  for await (const part of request) parts.push(part as Buffer);
  return Buffer.concat(parts);
}

async function file(path: string): Promise<string | Buffer> {
  if (path.startsWith('/lib/')) return readFile(inside(modules, path.slice(4)));
  if (path !== '/stats.ts' && !path.startsWith('/web/')) throw new Error('Not served');
  let source = stripTypeScriptTypes(await readFile(inside(root, path), 'utf8'));
  // Workers don't read import maps, so package names are replaced here.
  for (const [name, url] of Object.entries(libraries)) {
    source = source.replaceAll(`from '${name}'`, `from '${url}'`);
  }
  return source;
}

async function handle(request: IncomingMessage, response: ServerResponse, results: string) {
  const path = new URL(request.url ?? '/', 'http://localhost').pathname;
  // Isolation is what FFmpeg's threaded build needs.
  response.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  response.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
  response.setHeader('Cache-Control', 'no-store');

  const [, action, run, name] = path.split('/');
  if (request.method === 'POST' && run && /^[\w-]+$/.test(run)) {
    await mkdir(join(results, run), { recursive: true });
    if (action === 'report') {
      await appendFile(join(results, run, 'progress.jsonl'), `${String(await body(request))}\n`);
    } else if (action === 'upload' && name && /^[\w-]+\.\w+$/.test(name)) {
      await writeFile(join(results, run, name), await body(request));
    } else {
      response.statusCode = 404;
    }
    response.end();
    return;
  }

  if (path === '/') {
    response.setHeader('Content-Type', 'text/html');
    response.end(page);
    return;
  }
  const content = await file(path);
  response.setHeader('Content-Type', types[extname(path)] ?? 'application/octet-stream');
  response.end(content);
}

export async function serve(results: string) {
  const server = createServer((request, response) => {
    handle(request, response, results).catch(() => {
      response.statusCode = 404;
      response.end();
    });
  });
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  const { port } = server.address() as AddressInfo;
  return {
    // `localhost` counts as secure, so the camera is allowed.
    url: `http://localhost:${String(port)}/`,
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}
