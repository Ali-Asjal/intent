import { after } from 'next/server';
import { logError } from '../log';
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
      logError('mail', error);
    }
  });
}
