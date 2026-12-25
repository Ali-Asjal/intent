import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, vi } from 'vitest';
import { sending } from './mail';

try {
  process.loadEnvFile();
} catch {
  // CI sets the variables directly.
}

const outbox = await mkdtemp(join(tmpdir(), 'intent-mail-'));
process.env.MAIL_OUTBOX = outbox;

// Next.js runs this once an answer has gone out, which needs a running server.
vi.mock('next/server', async (original) => ({
  ...(await original<typeof import('next/server')>()),
  after: (work: () => Promise<void>) => {
    sending.push(work());
  },
}));

afterAll(async () => {
  await Promise.all(sending);
  await rm(outbox, { recursive: true, force: true });
});
