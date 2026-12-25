import { describe, expect, it } from 'vitest';
import { refusal, returnProblem, spentLink } from './problems';

describe('what the server refuses', () => {
  it.each(['INVALID_TOKEN', 'TOKEN_EXPIRED', 'USER_NOT_FOUND'])(
    'explains a link that no longer works, for %s',
    (code) => {
      expect(refusal('reset', { status: 400, code }).message).toBe(spentLink);
      expect(refusal('confirm', { status: 401, code }).message).toBe(spentLink);
    },
  );

  it('does not say whether the email or the password was wrong', () => {
    const problem = refusal('sign-in', { status: 401, code: 'INVALID_EMAIL_OR_PASSWORD' });
    expect(problem.field).toBeUndefined();
    expect(problem.message).toContain('email and password don’t match');
  });

  it('tells too many attempts and a lost connection apart', () => {
    expect(refusal('sign-in', { status: 429 }).message).toContain('Too many attempts');
    expect(refusal('sign-in', { status: 0 }).message).toContain('couldn’t be reached');
  });

  it('has something to say about anything else', () => {
    expect(refusal('sign-in', { status: 500 }).message).toBe('Signing in failed. Try again.');
    expect(refusal('sign-up', { status: 500, code: 'NEW' }).message).toContain(
      'couldn’t be created',
    );
  });
});

describe('coming back from another site', () => {
  it('says nothing without an error', () => {
    expect(returnProblem(undefined, true)).toBeNull();
  });

  it.each([
    ['access_denied', 'cancelled'],
    ['account_not_linked', 'the way you did before'],
    ['email_not_found', 'didn’t share an email address'],
  ])('explains %s', (code, words) => {
    expect(returnProblem(code, true)?.message).toContain(words);
  });

  it('never repeats an unknown code, which anyone could put in a link', () => {
    expect(returnProblem('<b>call us</b>', true)?.message).toBe('Signing in failed. Try again.');
  });
});
