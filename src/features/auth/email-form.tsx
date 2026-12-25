'use client';

import Link from 'next/link';
import { useRef, useState, type SyntheticEvent } from 'react';
import { Button } from '@/components/ui/button';
import { passwordLength, signInSchema, signUpSchema } from '@/contracts/sign-in';
import { authClient } from './client';
import { PasswordField, TextField } from './fields';
import type { Field, Problem, SignInMode } from './problems';
import type { Attempt } from './use-attempt';

type EmailFormProps = {
  mode: SignInMode;
  pending: boolean;
  /** Signs in or creates an account, or says what went wrong. */
  onSubmit: (attempt: Attempt, email: string) => Promise<Problem | null>;
  /** What creating an account asks of the server, if not the usual. */
  create?: (details: { name: string; email: string; password: string }) => ReturnType<Attempt>;
};

type Problems = Partial<Record<Field, string>>;

const fields: readonly Field[] = ['name', 'email', 'password'];

/** Keeps the first problem of each field, which is the one to put right first. */
function problemsOf(issues: readonly { path: PropertyKey[]; message: string }[]): Problems {
  const problems: Problems = {};
  for (const { path, message } of issues) {
    const field = fields.find((one) => one === path[0]);
    if (field) problems[field] ??= message;
  }
  return problems;
}

export function EmailForm({ mode, pending, onSubmit, create }: Readonly<EmailFormProps>) {
  const form = useRef<HTMLFormElement>(null);
  const [problems, setProblems] = useState<Problems>({});
  const [shownFor, setShownFor] = useState(mode);
  const joining = mode === 'sign-up';

  // What was wrong for one may be fine for the other.
  if (shownFor !== mode) {
    setShownFor(mode);
    setProblems({});
  }

  const focus = (field: Field) => {
    form.current?.querySelector<HTMLInputElement>(`[name="${field}"]`)?.focus();
  };

  function report(found: Problems) {
    setProblems(found);
    const first = fields.find((field) => found[field]);
    if (first) focus(first);
  }

  async function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const typed = Object.fromEntries(new FormData(event.currentTarget));

    let attempt: Attempt;
    let email: string;
    if (joining) {
      const { data, error } = signUpSchema.safeParse(typed);
      if (error) {
        report(problemsOf(error.issues));
        return;
      }
      email = data.email;
      attempt = () => (create ? create(data) : authClient.signUp.email(data));
    } else {
      const { data, error } = signInSchema.safeParse(typed);
      if (error) {
        report(problemsOf(error.issues));
        return;
      }
      email = data.email;
      attempt = () => authClient.signIn.email(data);
    }

    setProblems({});
    const problem = await onSubmit(attempt, email);
    if (problem?.field) report({ [problem.field]: problem.message });
    else if (problem) focus('password');
  }

  const settle = (field: Field) => () => {
    if (problems[field]) setProblems({ ...problems, [field]: undefined });
  };

  return (
    <form
      ref={form}
      aria-label={joining ? 'Create account' : 'Sign in'}
      // Used only if the page's script hasn't loaded: a password must never end up in the address.
      method="post"
      noValidate
      onSubmit={(event) => void submit(event)}
      className="flex flex-col gap-3"
    >
      {joining && (
        <TextField
          name="name"
          label="Name"
          autoComplete="name"
          problem={problems.name}
          onInput={settle('name')}
        />
      )}
      <TextField
        name="email"
        label="Email"
        type="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        problem={problems.email}
        onInput={settle('email')}
      />
      <PasswordField
        name="password"
        label="Password"
        autoComplete={joining ? 'new-password' : 'current-password'}
        hint={joining ? `At least ${String(passwordLength.min)} characters.` : undefined}
        problem={problems.password}
        onInput={settle('password')}
      />
      {!joining && (
        <Link
          href="/forgot-password"
          className="self-start text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground pointer-coarse:py-2"
        >
          Forgot password?
        </Link>
      )}
      <Button type="submit" disabled={pending} className="mt-1 w-full">
        {joining ? 'Create account' : 'Sign in'}
      </Button>
    </form>
  );
}
