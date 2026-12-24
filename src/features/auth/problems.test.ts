import { describe, expect, it } from 'vitest';
import { refusal, returnProblem } from './problems';

describe('what the server refuses', () => {
  it('puts an email address that is taken beside its field', () => {
    const code = 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL';
    expect(refusal('sign-up', { status: 422, code })).toEqual({
      field: 'email',
      message: 'This email already has an account. Sign in instead.',
    });
  });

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
    expect(returnProblem(undefined)).toBeNull();
  });

  it.each([
    ['access_denied', 'cancelled'],
    ['account_not_linked', 'the way you did before'],
    ['email_not_found', 'didn’t share an email address'],
  ])('explains %s', (code, words) => {
    expect(returnProblem(code)?.message).toContain(words);
  });

  it('never repeats an unknown code, which anyone could put in a link', () => {
    expect(returnProblem('<b>call us</b>')?.message).toBe('Signing in failed. Try again.');
  });
});
