/** The ways someone can get into an account, in the order they are shown. */
export const signInMethods = ['google', 'github', 'password'] as const;
export type SignInMethod = (typeof signInMethods)[number];

export type SignInMethodState = {
  method: SignInMethod;
  linked: boolean;
  /** Whether it can be used on this site as it is set up. */
  available: boolean;
  /** Whether removing it still leaves a way in. */
  removable: boolean;
};

/**
 * What there is to show: every method this site offers, and any the account has besides. One that
 * isn't offered here, such as a password without mail, doesn't count as a way in.
 */
export function describeSignInMethods(
  linked: readonly SignInMethod[],
  available: readonly SignInMethod[],
): SignInMethodState[] {
  const usable = linked.filter((method) => available.includes(method));
  return signInMethods
    .filter((method) => linked.includes(method) || available.includes(method))
    .map((method) => ({
      method,
      linked: linked.includes(method),
      available: available.includes(method),
      removable: linked.includes(method) && usable.some((other) => other !== method),
    }));
}

const day = 24 * 60 * 60_000;

/**
 * Whether a sign-in is new enough to change the ways into an account: less than a day old, as
 * Better Auth asks for its own sensitive changes.
 */
export const isRecentSignIn = (signedInAt: Date, now: number) => now - signedInAt.getTime() < day;
