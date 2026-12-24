'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { timeZoneHeader } from '@/contracts/sign-in';
import { authClient } from './client';

export function SignInOptions({ github }: Readonly<{ github: boolean }>) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signIn(attempt: () => Promise<{ error: { status: number } | null }>) {
    setPending(true);
    setError(null);
    const result = await attempt().catch(() => ({ error: { status: 0 } }));
    if (!result.error) return true;
    setError(
      result.error.status === 429
        ? 'Too many attempts. Wait a few minutes and try again.'
        : 'Signing in failed. Try again.',
    );
    setPending(false);
    return false;
  }

  async function continueAsGuest() {
    const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
    const signedIn = await signIn(() =>
      authClient.signIn.anonymous({ fetchOptions: { headers: { [timeZoneHeader]: timeZone } } }),
    );
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load drops cached account data
    if (signedIn) window.location.assign('/today');
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending} onClick={() => void continueAsGuest()}>
          Continue as guest
        </Button>
        {github && (
          <Button
            variant="outline"
            disabled={pending}
            onClick={() =>
              void signIn(() =>
                authClient.signIn.social({ provider: 'github', callbackURL: '/today' }),
              )
            }
          >
            Sign in with GitHub
          </Button>
        )}
      </div>
      <p className="text-sm text-muted-foreground">
        Guests start with sample goals and a planned week. Guest accounts are deleted after a day.
      </p>
      {error && (
        <p role="alert" className="text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
