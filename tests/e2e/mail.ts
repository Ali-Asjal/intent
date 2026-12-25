import { readdir, readFile } from 'node:fs/promises';
import { expect } from '@playwright/test';

/** Where the server puts messages instead of sending them. */
export const outbox = 'test-results/mail';

type Message = { to: string; subject: string; text: string };

async function mailTo(email: string) {
  const names = await readdir(outbox).catch(() => []);
  const messages = await Promise.all(
    names
      .sort()
      .map(async (name) => JSON.parse(await readFile(`${outbox}/${name}`, 'utf8')) as Message),
  );
  return messages.filter((message) => message.to === email);
}

/** The link in the newest message to an address, once it has had this many. */
export async function linkTo(email: string, subject: string, count = 1): Promise<string> {
  await expect.poll(async () => (await mailTo(email)).length).toBe(count);
  const message = (await mailTo(email)).at(-1);
  expect(message?.subject).toContain(subject);
  return /https?:\S+/.exec(message?.text ?? '')?.[0] ?? '';
}
