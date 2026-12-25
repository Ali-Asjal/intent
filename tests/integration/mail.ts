import { readdir, readFile } from 'node:fs/promises';
import type { Message } from '@/server/mail/mailer';

/** What is still being sent after an answer went out. */
export const sending: Promise<void>[] = [];

/** Every message to an address so far, the oldest first. */
export async function mailTo(email: string): Promise<Message[]> {
  await Promise.all(sending);
  const folder = process.env.MAIL_OUTBOX ?? '';
  const names = await readdir(folder).catch(() => []);
  const messages = await Promise.all(
    names.sort().map(async (name) => {
      return JSON.parse(await readFile(`${folder}/${name}`, 'utf8')) as Message;
    }),
  );
  return messages.filter((message) => message.to === email.toLowerCase());
}

/** The token in the link of a message. */
export function tokenIn(message: Message | undefined): string {
  const token = /#token=(\S+)/.exec(message?.text ?? '')?.[1];
  if (!token) throw new Error('The message has no link with a token.');
  return decodeURIComponent(token);
}
