import { mailSettings } from '../env';
import { outbox } from './outbox';
import { resend } from './resend';

export type Message = { to: string; subject: string; text: string; html: string };

export type Mailer = {
  /** Fails if the message was not accepted. The error never says who it was for. */
  send: (message: Message) => Promise<void>;
};

/** Sends mail the way it is set up here, or null where it isn't. */
export function mailer(): Mailer | null {
  const settings = mailSettings();
  if (!settings) return null;
  return settings.kind === 'outbox' ? outbox(settings.folder) : resend(settings);
}
