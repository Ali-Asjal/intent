import { after } from 'next/server';
import type { Mailer, Message } from './mailer';

/**
 * Sends once the answer has gone out. Waiting for the mail service, or passing on its refusal,
 * would tell someone who only guesses at an address that it has an account.
 */
export function sendLater(mailer: Mailer, message: Message): void {
  after(async () => {
    try {
      await mailer.send(message);
    } catch (error) {
      console.error('Mail was not sent:', describe(error));
    }
  });
}

/** Never the message of an unknown error, which could quote an address. */
function describe(error: unknown) {
  if (!(error instanceof Error)) return typeof error;
  return 'status' in error ? `${error.name} ${String(error.status)}` : error.name;
}
