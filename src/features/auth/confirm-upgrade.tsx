'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { authClient } from './client';
import { Done, SpentLink } from './link-outcome';
import { spentLink } from './problems';
import { useAttempt } from './use-attempt';
import { useLinkToken } from './use-link-token';

export function ConfirmUpgrade() {
  const token = useLinkToken();
  return token === undefined ? null : <Confirm key={token} token={token} />;
}

/** Asks for a press, because mail scanners open every link and would confirm without anyone. */
function Confirm({ token }: Readonly<{ token: string }>) {
  const [outcome, setOutcome] = useState<{ signedIn: boolean }>();
  const { pending, message, attempt } = useAttempt();

  async function confirm() {
    let signedIn = false;
    const { problem } = await attempt(async () => {
      const result = await authClient.$fetch<{ signedIn: boolean }>('/upgrade-guest/confirm', {
        method: 'POST',
        body: { token },
      });
      signedIn = result.data?.signedIn === true;
      return result;
    }, 'confirm');
    if (!problem) setOutcome({ signedIn });
  }

  if (outcome) {
    return outcome.signedIn ? (
      <Done title="Account created" href="/today" action="Open today">
        Everything you made as a guest is in it.
      </Done>
    ) : (
      <Done title="Account created">Sign in to find everything made as a guest.</Done>
    );
  }
  if (!token || message === spentLink) {
    return (
      <SpentLink>
        <p className="text-sm text-muted-foreground">
          If your guest account is still open, ask again from Settings.
        </p>
        <Button asChild>
          <Link href="/">Back to the start</Link>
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
        Confirm only if you asked to keep a guest account yourself.
      </p>
      <Button disabled={pending} onClick={() => void confirm()}>
        Keep this account
      </Button>
    </div>
  );
}
