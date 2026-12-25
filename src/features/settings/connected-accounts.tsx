'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useAccount } from '@/components/layout/account';
import { Button } from '@/components/ui/button';
import { signInMethodsSchema, type SignInMethods } from '@/contracts/account-methods';
import type { SignInProvider } from '@/contracts/sign-in';
import type { SignInMethod } from '@/domain/account/sign-in-methods';
import { send } from '../api-client';
import { CheckMail } from '../auth/check-mail';
import { authClient } from '../auth/client';
import { EmailForm } from '../auth/email-form';
import type { Problem } from '../auth/problems';
import { ProviderIcon } from '../auth/provider-icon';
import { useAttempt, type Attempt } from '../auth/use-attempt';
import { ErrorMessage } from '../goals/controls';

const names: Record<SignInMethod, string> = {
  google: 'Google',
  github: 'GitHub',
  password: 'Email and password',
};

const key = ['sign-in-methods'];
// Where Google and GitHub send the browser back to, so that the outcome is in sight.
const back = '/settings#connected-accounts';

const connect = (provider: SignInProvider) => () =>
  authClient.linkSocial({ provider, callbackURL: back, errorCallbackURL: back });

/** The ways into the account. For a guest, connecting one is what makes the account permanent. */
export function ConnectedAccounts({ returned }: Readonly<{ returned: Problem | null }>) {
  const { isGuest } = useAccount();
  const methods = useQuery({
    queryKey: key,
    queryFn: async () =>
      signInMethodsSchema.parse(await (await send('/account/sign-in-methods')).json()),
  });
  const { pending, message, attempt } = useAttempt(returned?.message ?? null);

  return (
    <div className="flex flex-col gap-2 py-3">
      {message && (
        <p role="alert" className="text-sm text-alert">
          {message}
        </p>
      )}
      <ErrorMessage error={methods.error} />
      {methods.isPending && <p className="text-sm text-muted-foreground">Loading…</p>}
      {methods.data &&
        (isGuest ? (
          <Upgrade
            methods={methods.data.methods}
            pending={pending}
            onConnect={(provider) => void attempt(connect(provider), 'link')}
            attempt={attempt}
          />
        ) : (
          <Methods
            {...methods.data}
            pending={pending}
            onConnect={(provider) => void attempt(connect(provider), 'link')}
          />
        ))}
    </div>
  );
}

function Methods({
  email,
  methods,
  pending,
  onConnect,
}: Readonly<SignInMethods & { pending: boolean; onConnect: (provider: SignInProvider) => void }>) {
  const queryClient = useQueryClient();
  const removal = useMutation({
    mutationFn: (method: SignInMethod) => send(`/account/sign-in-methods/${method}`, 'DELETE'),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
  const mail = useAttempt();
  const [sent, setSent] = useState(false);

  // Choosing a password by mail proves that the address belongs to whoever chooses it.
  async function addPassword() {
    if (!email) return;
    const { problem } = await mail.attempt(
      () => authClient.requestPasswordReset({ email }),
      'send-mail',
    );
    if (problem) return;
    mail.setPending(false);
    setSent(true);
  }

  return (
    <>
      <p className="text-sm text-muted-foreground">
        Any of these opens this account. The addresses don’t have to match.
      </p>
      <ul className="flex flex-col divide-y">
        {methods.map(({ method, linked, removable }) => (
          <li key={method} className="flex min-h-14 flex-wrap items-center gap-2 py-2">
            <span className="flex-1 text-sm">{names[method]}</span>
            <span className="text-sm text-muted-foreground">
              {linked ? 'Connected' : 'Not connected'}
            </span>
            {linked && removable && (
              <Button
                variant="outline"
                size="sm"
                disabled={removal.isPending}
                aria-label={`Remove ${names[method]}`}
                onClick={() => {
                  removal.mutate(method);
                }}
              >
                Remove
              </Button>
            )}
            {!linked &&
              (method === 'password' ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={mail.pending}
                  onClick={() => void addPassword()}
                >
                  Add password
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pending}
                  aria-label={`Connect ${names[method]}`}
                  onClick={() => {
                    onConnect(method);
                  }}
                >
                  <ProviderIcon provider={method} />
                  Connect
                </Button>
              ))}
          </li>
        ))}
      </ul>
      {methods.filter((one) => one.linked).length === 1 && (
        <p className="text-xs text-muted-foreground">Your only way to sign in can’t be removed.</p>
      )}
      <p role="status" className="text-sm empty:hidden">
        {sent &&
          `A link to choose a password is on its way to ${String(email)}. Choosing it signs you out everywhere.`}
      </p>
      {mail.message && (
        <p role="alert" className="text-sm text-alert">
          {mail.message}
        </p>
      )}
      <ErrorMessage error={removal.error} />
    </>
  );
}

function Upgrade({
  methods,
  pending,
  onConnect,
  attempt,
}: Readonly<{
  methods: SignInMethods['methods'];
  pending: boolean;
  onConnect: (provider: SignInProvider) => void;
  attempt: ReturnType<typeof useAttempt>['attempt'];
}>) {
  const [sentTo, setSentTo] = useState<string>();
  const offered = methods.filter((one) => one.available).map((one) => one.method);
  const providers = offered.filter((method) => method !== 'password');

  async function submit(ask: Attempt, email: string) {
    const { problem } = await attempt(ask, 'sign-up');
    if (!problem) setSentTo(email);
    return problem;
  }

  if (offered.length === 0) {
    return <p className="text-sm">Guest accounts can’t be kept on this copy of Intent.</p>;
  }
  if (sentTo) {
    return (
      <CheckMail>
        <p className="text-sm text-muted-foreground">
          A message is on its way to <span className="break-words text-foreground">{sentTo}</span>.
          Open its link in this browser to keep your work and stay signed in. It can take a few
          minutes, and may be in spam.
        </p>
      </CheckMail>
    );
  }
  return (
    <>
      <p className="text-sm">
        Guest accounts are deleted after a day. Create an account to keep your goals, calendar,
        sessions and recordings.
      </p>
      {providers.map((provider) => (
        <Button
          key={provider}
          variant="outline"
          disabled={pending}
          onClick={() => {
            onConnect(provider);
          }}
        >
          <ProviderIcon provider={provider} />
          Continue with {names[provider]}
        </Button>
      ))}
      {offered.includes('password') && (
        <EmailForm
          mode="sign-up"
          // The attempt's own pending state covers the other buttons too.
          pending={pending}
          create={(details) =>
            authClient.$fetch('/upgrade-guest/email', { method: 'POST', body: details })
          }
          onSubmit={submit}
        />
      )}
    </>
  );
}
