/**
 * Fetches Satoshi, which the app serves itself. Its licence allows that but not sharing the file
 * through a repository, so it is downloaded on install and ignored by Git. See
 * `docs/adr/0012-visual-identity.md`.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const source =
  'https://cdn.fontshare.com/wf/NWBQYJIM7GCZ5XWD7D26ARB3VDY55ZRT/K63EV2KZIGKLE7RANQ2U42S6SVHU5RJ7/X6XYTKIVDUW7GZTZPZNN4EUM5KH54KHF.woff2';
// The exact file that was checked, so that a different one is never served.
const checksum = 'e739aff9b4d02c264341d6d4872edcda28e79373aeda936f659566a1cd3eb47f';
const target = join(import.meta.dirname, '../public/fonts/satoshi-variable-1.woff2');

const isExpected = (file: Uint8Array) =>
  createHash('sha256').update(file).digest('hex') === checksum;

async function fetchFont() {
  const saved = await readFile(target).catch(() => null);
  if (saved && isExpected(saved)) return;
  const response = await fetch(source, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`the server answered ${String(response.status)}`);
  const file = new Uint8Array(await response.arrayBuffer());
  if (!isExpected(file)) throw new Error('the file is not the one expected');
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, file);
}

try {
  await fetchFont();
} catch (error) {
  // The app works without it, in the system's own font, so an install is not worth failing.
  const reason = error instanceof Error ? error.message : 'unknown error';
  console.warn(`Satoshi was not downloaded: ${reason}. Run \`npm run fonts\` to try again.`);
}
