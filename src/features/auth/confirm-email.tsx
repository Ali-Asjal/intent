'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { authClient } from './client';
import { Done, SpentLink } from './link-outcome';
import { spentLink } from './problems';
import { useAttempt } from './use-attempt';
import { useLinkToken } from './use-link-token';

export function ConfirmEmail() {
  const token = useLinkToken();
  // Another link opened in the same tab changes only the token, and has to start afresh.
  return token === undefined ? null : <Confirm key={token} token={token} />;
}

/** Asks for a press, because mail scanners open every link and would confirm without anyone. */
function Confirm({ token }: Readonly<{ token: string }>) {
  const [done, setDone] = useState(false);
  const { pending, message, attempt } = useAttempt();

  async function confirm() {
    const { problem } = await attempt(
      () => authClient.verifyEmail({ query: { token } }),
      'confirm',
    );
    if (!problem) setDone(true);
  }

  if (done) return <Done title="Address confirmed">Sign in to start using your account.</Done>;
  if (!token || message === spentLink) {
    return (
      <SpentLink>
        <p className="text-sm text-muted-foreground">
          Sign in with your email and password, and a new link will be sent.
        </p>
        <Button asChild>
          <Link href="/">Sign in</Link>
        </Button>
      </SpentLink>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {message && (
        <p role="alert" className="text-sm text-alert">
          {message}
        </p>
      )}
      <p className="text-sm text-muted-foreground">
        Confirm only if you made an Intent account with this address yourself.
      </p>
      <Button disabled={pending} onClick={() => void confirm()}>
        Confirm email address
      </Button>
    </div>
  );
}
