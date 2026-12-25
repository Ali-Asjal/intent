'use client';

import { useRef, useState, type SyntheticEvent } from 'react';
import { Button } from '@/components/ui/button';
import { forgotPasswordSchema } from '@/contracts/sign-in';
import { CheckMail } from './check-mail';
import { authClient } from './client';
import { TextField } from './fields';
import { useAttempt } from './use-attempt';

export function ForgotPassword() {
  const form = useRef<HTMLFormElement>(null);
  const [wrong, setWrong] = useState<string>();
  const [sentTo, setSentTo] = useState<string>();
  const { pending, message, attempt } = useAttempt();

  async function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const typed = Object.fromEntries(new FormData(event.currentTarget));
    const { data, error } = forgotPasswordSchema.safeParse(typed);
    if (error) {
      setWrong(error.issues[0]?.message);
      form.current?.querySelector('input')?.focus();
      return;
    }
    const { problem } = await attempt(() => authClient.requestPasswordReset(data), 'send-mail');
    if (!problem) setSentTo(data.email);
  }

  if (sentTo) {
    return (
      <CheckMail>
        <p className="text-sm text-muted-foreground">
          If <span className="break-words text-foreground">{sentTo}</span> has an account, a link to
          choose a new password is on its way. It works once, for an hour. It can take a few
          minutes, and may be in spam.
        </p>
      </CheckMail>
    );
  }

  return (
    <form
      ref={form}
      aria-label="Forgot password"
      // Used only if the page's script hasn't loaded, to keep the address out of the page's own.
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
      <TextField
        name="email"
        label="Email"
        type="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        problem={wrong}
        onInput={() => {
          setWrong(undefined);
        }}
      />
      <Button type="submit" disabled={pending} className="mt-1 w-full">
        Send a link
      </Button>
    </form>
  );
}
