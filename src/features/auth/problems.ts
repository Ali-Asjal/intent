export type SignInMode = 'sign-in' | 'sign-up';

export type Field = 'name' | 'email' | 'password';

/** What was asked of the server. */
export type Request = SignInMode | 'send-mail' | 'confirm' | 'reset' | 'link';

/** Something to put right, beside the field it is about if there is one. */
export type Problem = { message: string; field?: Field };

const failed: Record<Request, string> = {
  'sign-in': 'Signing in failed. Try again.',
  'sign-up': 'Your account couldn’t be created. Try again.',
  'send-mail': 'The message couldn’t be sent. Try again.',
  confirm: 'Your address couldn’t be confirmed. Try again.',
  reset: 'Your password couldn’t be changed. Try again.',
  link: 'That account couldn’t be connected. Try again.',
};

export const spentLink = 'This link has expired or was already used. Ask for a new one.';

/** What to say when the server refuses. No status means that it was never reached. */
export function refusal(request: Request, error: { status?: number; code?: string }): Problem {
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
    case 'SESSION_NOT_FRESH':
      return { message: 'Sign out and sign in again before connecting an account.' };
    case 'EMAIL_IN_USE':
      return { message: 'This address already has an account. Sign in to that one instead.' };
    case 'EMAIL_NOT_VERIFIED':
      return { message: 'Confirm your email address first.' };
    case 'INVALID_TOKEN':
    case 'TOKEN_EXPIRED':
    // The account is gone, or its address has changed.
    case 'USER_NOT_FOUND':
      return { message: spentLink };
    default:
      return { message: failed[request] };
  }
}

/**
 * What to say when Google or GitHub sends someone back without signing them in. `withEmail` is
 * whether signing in with a password is offered here.
 */
export function returnProblem(code: string | undefined, withEmail: boolean): Problem | null {
  switch (code) {
    case undefined:
      return null;
    case 'access_denied':
      return { message: 'Signing in was cancelled.' };
    case 'account_not_linked':
      return {
        message: withEmail
          ? 'This email already has an account. Sign in the way you did before, or choose “Forgot password?” to confirm that the address is yours.'
          : 'This email already has an account. Sign in the way you did before.',
      };
    case 'email_not_found':
      return { message: 'That account didn’t share an email address, which Intent needs.' };
    default:
      return { message: failed['sign-in'] };
  }
}

/** What to say when Google or GitHub sends someone back to Settings without connecting. */
export function linkProblem(code: string | undefined): Problem | null {
  switch (code) {
    case undefined:
      return null;
    case 'access_denied':
      return { message: 'Connecting was cancelled.' };
    case 'email_in_use':
      return {
        message:
          'That address already has its own Intent account. To use that one, sign out and sign in to it.',
      };
    case 'account_already_linked_to_different_user':
      return { message: 'That account already opens another Intent account.' };
    case 'email_not_verified':
    case 'unable_to_link_account':
      return {
        message: 'That account couldn’t be connected. Check that its email address is confirmed.',
      };
    default:
      return { message: failed.link };
  }
}
