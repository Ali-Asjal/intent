import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Mailer } from './mailer';

/** For local work and tests: puts each message in a folder as a file, and sends nothing. */
export function outbox(folder: string): Mailer {
  return {
    async send(message) {
      await mkdir(folder, { recursive: true });
      const name = `${String(Date.now())}-${crypto.randomUUID()}.json`;
      await writeFile(join(folder, name), JSON.stringify(message, null, 2));
    },
  };
}
