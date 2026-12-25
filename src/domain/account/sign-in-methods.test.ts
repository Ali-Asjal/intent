import { describe, expect, it } from 'vitest';
import { describeSignInMethods, isRecentSignIn, signInMethods } from './sign-in-methods';

const removable = (...args: Parameters<typeof describeSignInMethods>) =>
  describeSignInMethods(...args)
    .filter((one) => one.removable)
    .map((one) => one.method);

describe('the ways into an account', () => {
  it('lists what the site offers, linked or not', () => {
    const states = describeSignInMethods(['github'], signInMethods);
    expect(states.map((one) => [one.method, one.linked])).toEqual([
      ['google', false],
      ['github', true],
      ['password', false],
    ]);
  });

  it('never lets the last one be removed', () => {
    for (const method of signInMethods) {
      expect(removable([method], signInMethods)).toEqual([]);
    }
  });

  it('lets any one of several be removed', () => {
    expect(removable(['google', 'github'], signInMethods)).toEqual(['google', 'github']);
    expect(removable(signInMethods, signInMethods)).toEqual(['google', 'github', 'password']);
  });

  it('does not count one that cannot be used here as a way in', () => {
    // Without mail, a password opens nothing.
    expect(removable(['google', 'password'], ['google', 'github'])).toEqual(['password']);
    expect(removable(['password'], ['google'])).toEqual([]);
  });

  it('still shows a linked one that the site no longer offers', () => {
    const states = describeSignInMethods(['password'], ['google']);
    expect(states.at(-1)).toMatchObject({ method: 'password', linked: true, available: false });
  });
});

describe('a recent sign-in', () => {
  it('is one from less than a day ago', () => {
    const now = Date.UTC(2026, 11, 24, 12);
    expect(isRecentSignIn(new Date(now - 24 * 60 * 60_000 + 1), now)).toBe(true);
    expect(isRecentSignIn(new Date(now - 24 * 60 * 60_000), now)).toBe(false);
  });
});
