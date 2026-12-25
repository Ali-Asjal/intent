import { useState } from 'react';
import { refusal, type Problem, type Request } from './problems';

export type Attempt = () => Promise<{ error: { status: number; code?: string } | null }>;

type Outcome = { problem: Problem | null; code?: string };

/** Asks the server for one thing at a time, and says what went wrong. */
export function useAttempt(initial: string | null = null) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState(initial);

  /** Stays pending after a success, for when the page is about to be left. */
  async function attempt(ask: Attempt, request: Request): Promise<Outcome> {
    setPending(true);
    setMessage(null);
    const { error } = await ask().catch(() => ({ error: { status: 0, code: undefined } }));
    if (!error) return { problem: null };
    const problem = refusal(request, error);
    setPending(false);
    if (!problem.field) setMessage(problem.message);
    return { problem, code: error.code };
  }

  return { pending, setPending, message, setMessage, attempt };
}
