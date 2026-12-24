'use client';

import { Tabs } from 'radix-ui';
import { useEffect, useState } from 'react';
import { segmentedGroup, segmentedItem } from '@/components/layout/segmented';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/components/ui/cn';
import { timeZoneHeader, type SignInProvider } from '@/contracts/sign-in';
import { authClient } from './client';
import { EmailForm } from './email-form';
import { refusal, type Problem, type SignInMode } from './problems';
import { ProviderIcon } from './provider-icon';

const modes: { mode: SignInMode; label: string }[] = [
  { mode: 'sign-in', label: 'Sign in' },
  { mode: 'sign-up', label: 'Create account' },
];

const providerNames: Record<SignInProvider, string> = { google: 'Google', github: 'GitHub' };

type SignInOptionsProps = {
  /** The other sites that are set up here. */
  providers: readonly SignInProvider[];
  /** What went wrong at one of them, for someone who was just sent back. */
  returned: Problem | null;
};

function openToday() {
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load drops cached account data
  window.location.assign('/today');
}

export function SignInOptions({ providers, returned }: Readonly<SignInOptionsProps>) {
  const [mode, setMode] = useState<SignInMode>('sign-in');
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState(returned?.message ?? null);

  // Coming back with the browser's Back button can show this page as it was left, still waiting.
  useEffect(() => {
    const wake = (event: PageTransitionEvent) => {
      if (event.persisted) setPending(false);
    };
    window.addEventListener('pageshow', wake);
    return () => {
      window.removeEventListener('pageshow', wake);
    };
  }, []);

  /** Stays pending after a success, because the page is about to be left. */
  async function attempt(
    request: () => Promise<{ error: { status: number; code?: string } | null }>,
    as: SignInMode = 'sign-in',
  ): Promise<Problem | null> {
    setPending(true);
    setMessage(null);
    const { error } = await request().catch(() => ({ error: { status: 0 } }));
    if (!error) return null;
    const problem = refusal(as, error);
    setPending(false);
    if (!problem.field) setMessage(problem.message);
    return problem;
  }

  async function continueAsGuest() {
    const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
    const problem = await attempt(() =>
      authClient.signIn.anonymous({ fetchOptions: { headers: { [timeZoneHeader]: timeZone } } }),
    );
    if (!problem) openToday();
  }

  return (
    <Card className="flex flex-col gap-4 p-5">
      <Tabs.Root
        value={mode}
        onValueChange={(value) => {
          setMode(value === 'sign-up' ? 'sign-up' : 'sign-in');
          setMessage(null);
        }}
        className="flex flex-col gap-4"
      >
        <Tabs.List aria-label="Account" className={segmentedGroup}>
          {modes.map((one) => (
            <Tabs.Trigger key={one.mode} value={one.mode} asChild>
              <Button
                variant="ghost"
                size="sm"
                className={cn(segmentedItem(mode === one.mode), 'flex-1 pointer-coarse:h-10')}
              >
                {one.label}
              </Button>
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        {message && (
          <p role="alert" className="text-sm text-alert">
            {message}
          </p>
        )}
        {/* One panel for both, so that what was typed is kept. Its fields take focus, not itself. */}
        <Tabs.Content value={mode} tabIndex={-1}>
          <EmailForm
            mode={mode}
            pending={pending}
            onSubmit={async (request) => {
              const problem = await attempt(request, mode);
              if (!problem) openToday();
              return problem;
            }}
          />
        </Tabs.Content>
      </Tabs.Root>

      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span aria-hidden className="h-px flex-1 bg-border" />
        or
        <span aria-hidden className="h-px flex-1 bg-border" />
      </div>

      <div className="flex flex-col gap-2">
        {providers.map((provider) => (
          <Button
            key={provider}
            variant="outline"
            disabled={pending}
            onClick={() =>
              void attempt(() =>
                authClient.signIn.social({
                  provider,
                  callbackURL: '/today',
                  errorCallbackURL: '/',
                }),
              )
            }
          >
            <ProviderIcon provider={provider} />
            Continue with {providerNames[provider]}
          </Button>
        ))}
        <Button variant="outline" disabled={pending} onClick={() => void continueAsGuest()}>
          Continue as guest
        </Button>
        <p className="text-xs text-muted-foreground">
          Guests start with sample goals and a planned week. Guest accounts are deleted after a day.
        </p>
      </div>
    </Card>
  );
}
