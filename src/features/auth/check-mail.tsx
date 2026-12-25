'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { authClient } from './client';
import { useAttempt } from './use-attempt';

/** Takes focus, because it replaces the form that had it. */
export function CheckMail({ children }: Readonly<{ children: ReactNode }>) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  return (
    <div className="flex flex-col gap-3">
      <h2 ref={heading} tabIndex={-1} className="text-xl font-semibold outline-none">
        Check your mail
      </h2>
      {children}
    </div>
  );
}

type ConfirmSentProps = { email: string; onBack: () => void };

/** Says the same whether or not the address had an account, which only its owner is told. */
export function ConfirmSent({ email, onBack }: Readonly<ConfirmSentProps>) {
  const { pending, setPending, message, setMessage, attempt } = useAttempt();

  async function sendAgain() {
    const { problem } = await attempt(
      () => authClient.sendVerificationEmail({ email }),
      'send-mail',
    );
    if (problem) return;
    setPending(false);
    setMessage('If the address still has to be confirmed, a new link is on its way.');
  }

  return (
    <CheckMail>
      <p className="text-sm text-muted-foreground">
        A message is on its way to <span className="break-words text-foreground">{email}</span>.
        Open the link in it to confirm your address, then sign in. It can take a few minutes, and
        may be in spam.
      </p>
      <p role="status" className="text-sm empty:hidden">
        {message}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={pending} onClick={() => void sendAgain()}>
          Send it again
        </Button>
        <Button variant="ghost" onClick={onBack}>
          Back to sign in
        </Button>
      </div>
    </CheckMail>
  );
}
