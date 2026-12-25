'use client';

import Link from 'next/link';
import { useRef, useState, type SyntheticEvent } from 'react';
import { Button } from '@/components/ui/button';
import { passwordLength, resetPasswordSchema } from '@/contracts/sign-in';
import { authClient } from './client';
import { PasswordField } from './fields';
import { Done, SpentLink } from './link-outcome';
import { spentLink } from './problems';
import { useAttempt } from './use-attempt';
import { useLinkToken } from './use-link-token';

export function ResetPassword() {
  const token = useLinkToken();
  // Another link opened in the same tab changes only the token, and has to start afresh.
  return token === undefined ? null : <ChoosePassword key={token} token={token} />;
}

function ChoosePassword({ token }: Readonly<{ token: string }>) {
  const form = useRef<HTMLFormElement>(null);
  const [wrong, setWrong] = useState<string>();
  const [done, setDone] = useState(false);
  const { pending, message, attempt } = useAttempt();

  async function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !token) return;
    const typed = Object.fromEntries(new FormData(event.currentTarget));
    const { data, error } = resetPasswordSchema.safeParse(typed);
    if (error) {
      setWrong(error.issues[0]?.message);
      form.current?.querySelector('input')?.focus();
      return;
    }
    const { problem } = await attempt(
      () => authClient.resetPassword({ newPassword: data.password, token }),
      'reset',
    );
    if (!problem) setDone(true);
  }

  if (done) {
    return (
      <Done title="Password changed">
        You are signed out everywhere. Sign in with your new password.
      </Done>
    );
  }
  if (!token || message === spentLink) {
    return (
      <SpentLink>
        <Button asChild>
          <Link href="/forgot-password">Send a new link</Link>
        </Button>
      </SpentLink>
    );
  }

  return (
    <form
      ref={form}
      aria-label="Choose a new password"
      // Used only if the page's script hasn't loaded: a password must never end up in the address.
      method="post"
      noValidate
      onSubmit={(event) => void submit(event)}
      className="flex flex-col gap-3"
    >
      {message && (
        <p role="alert" className="text-sm text-alert">
          {message}
        </p>
      )}
      <PasswordField
        name="password"
        label="New password"
        autoComplete="new-password"
        hint={`At least ${String(passwordLength.min)} characters.`}
        problem={wrong}
        onInput={() => {
          setWrong(undefined);
        }}
      />
      <Button type="submit" disabled={pending} className="mt-1 w-full">
        Change password
      </Button>
    </form>
  );
}
