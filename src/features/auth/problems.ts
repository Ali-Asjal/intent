export type SignInMode = 'sign-in' | 'sign-up';

export type Field = 'name' | 'email' | 'password';

/** Something to put right, beside the field it is about if there is one. */
export type Problem = { message: string; field?: Field };

const failed: Record<SignInMode, string> = {
  'sign-in': 'Signing in failed. Try again.',
  'sign-up': 'Your account couldn’t be created. Try again.',
};

/** What to say when the server refuses. No status means that it was never reached. */
export function refusal(mode: SignInMode, error: { status?: number; code?: string }): Problem {
  if (error.status === 429) {
    return { message: 'Too many attempts. Wait a few minutes and try again.' };
  }
  if (!error.status) {
    return { message: 'Intent couldn’t be reached. Check your connection and try again.' };
  }
  switch (error.code) {
    case 'INVALID_EMAIL_OR_PASSWORD':
      return {
        message:
          'That email and password don’t match. If you joined with Google or GitHub, continue with that instead.',
      };
    case 'USER_ALREADY_EXISTS':
    case 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL':
      return { field: 'email', message: 'This email already has an account. Sign in instead.' };
    default:
      return { message: failed[mode] };
  }
}

/** What to say when Google or GitHub sends someone back without signing them in. */
export function returnProblem(code: string | undefined): Problem | null {
  switch (code) {
    case undefined:
      return null;
    case 'access_denied':
      return { message: 'Signing in was cancelled.' };
    case 'account_not_linked':
      return {
        message:
          'This email already has an account. Sign in the way you did before, such as with your password.',
      };
    case 'email_not_found':
      return { message: 'That account didn’t share an email address, which Intent needs.' };
    default:
      return { message: failed['sign-in'] };
  }
}
