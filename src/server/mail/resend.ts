import type { Mailer } from './mailer';

const address = 'https://api.resend.com/emails';
const patience = 10_000;

/** Only the status: the service's own message can quote the address. */
export class MailError extends Error {
  override name = 'MailError';
  constructor(readonly status: number) {
    super(`The mail service answered ${String(status)}.`);
  }
}

export function resend({ key, from }: { key: string; from: string }): Mailer {
  return {
    async send({ to, subject, text, html }) {
      const response = await fetch(address, {
        method: 'POST',
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify({ from, to, subject, text, html }),
        signal: AbortSignal.timeout(patience),
      });
      if (!response.ok) throw new MailError(response.status);
    },
  };
}
