import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { returnProblem } from './problems';
import { SignInOptions } from './sign-in-options';

const page = (withEmail: boolean, code?: string) =>
  renderToStaticMarkup(
    <SignInOptions
      providers={['google', 'github']}
      withEmail={withEmail}
      returned={returnProblem(code, withEmail)}
    />,
  );

describe('the ways to sign in', () => {
  it('include a password only where mail can be sent', () => {
    expect(page(true)).toContain('type="password"');
    expect(page(true)).toContain('Forgot password?');

    const without = page(false);
    expect(without).not.toMatch(/password|<input|Create account/i);
    for (const way of ['Google', 'GitHub']) expect(without).toContain(`Continue with ${way}`);
    expect(without).toContain('Continue as guest');
  });

  it('say what went wrong at another site, with or without a password', () => {
    expect(page(false, 'access_denied')).toContain('Signing in was cancelled.');
    expect(page(false, 'account_not_linked')).not.toMatch(/password/i);
    expect(page(true, 'account_not_linked')).toContain('to confirm that the address is yours');
  });
});
