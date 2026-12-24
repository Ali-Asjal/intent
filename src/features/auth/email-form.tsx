'use client';

import { Eye, EyeOff } from 'lucide-react';
import { useId, useRef, useState, type ComponentProps, type SyntheticEvent } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { passwordLength, signInSchema, signUpSchema } from '@/contracts/sign-in';
import { authClient } from './client';
import type { Field, Problem, SignInMode } from './problems';

type Attempt = () => Promise<{ error: { status: number; code?: string } | null }>;

type EmailFormProps = {
  mode: SignInMode;
  pending: boolean;
  /** Signs in, or says what went wrong. */
  onSubmit: (attempt: Attempt) => Promise<Problem | null>;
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

export function EmailForm({ mode, pending, onSubmit }: Readonly<EmailFormProps>) {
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
    if (joining) {
      const { data, error } = signUpSchema.safeParse(typed);
      if (error) {
        report(problemsOf(error.issues));
        return;
      }
      attempt = () => authClient.signUp.email(data);
    } else {
      const { data, error } = signInSchema.safeParse(typed);
      if (error) {
        report(problemsOf(error.issues));
        return;
      }
      attempt = () => authClient.signIn.email(data);
    }

    setProblems({});
    const problem = await onSubmit(attempt);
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
      <Button type="submit" disabled={pending} className="mt-1 w-full">
        {joining ? 'Create account' : 'Sign in'}
      </Button>
    </form>
  );
}

type TextFieldProps = ComponentProps<typeof Input> & {
  name: Field;
  label: string;
  hint?: string;
  problem: string | undefined;
};

function TextField({ label, hint, problem, children, className, ...input }: TextFieldProps) {
  const id = useId();
  const note = problem ?? hint;
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          required
          aria-invalid={problem !== undefined}
          aria-describedby={note ? `${id}-note` : undefined}
          className={cn(problem && 'border-alert hover:border-alert', className)}
          {...input}
        />
        {children}
      </div>
      {note && (
        <p
          id={`${id}-note`}
          className={cn('text-xs', problem ? 'text-alert' : 'text-muted-foreground')}
        >
          {note}
        </p>
      )}
    </div>
  );
}

function PasswordField(props: TextFieldProps) {
  const [shown, setShown] = useState(false);
  const Icon = shown ? EyeOff : Eye;
  return (
    <TextField
      {...props}
      type={shown ? 'text' : 'password'}
      autoCapitalize="none"
      spellCheck={false}
      // Edge adds a button of its own that does the same.
      className="pr-11 pointer-coarse:pr-12 [&::-ms-reveal]:hidden"
    >
      <Button
        variant="ghost"
        size="icon"
        aria-label="Show password"
        aria-pressed={shown}
        className="absolute inset-y-0 right-0 my-auto size-9 text-muted-foreground hover:bg-transparent hover:text-foreground pointer-coarse:size-11"
        onClick={() => {
          setShown(!shown);
        }}
      >
        <Icon aria-hidden />
      </Button>
    </TextField>
  );
}
