import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attemptLimit, providerCredentials } from './env';

beforeEach(() => {
  vi.stubEnv('VERCEL_ENV', '');
  for (const site of ['GOOGLE', 'GITHUB']) {
    vi.stubEnv(`${site}_CLIENT_ID`, `${site} id`);
    vi.stubEnv(`${site}_CLIENT_SECRET`, `${site} secret`);
  }
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('the sites that can sign people in', () => {
  it('are those that are set up', () => {
    expect(providerCredentials()).toEqual({
      google: { clientId: 'GOOGLE id', clientSecret: 'GOOGLE secret' },
      github: { clientId: 'GITHUB id', clientSecret: 'GITHUB secret' },
    });
  });

  it('need both an ID and a secret', () => {
    vi.stubEnv('GOOGLE_CLIENT_SECRET', '');
    expect(Object.keys(providerCredentials())).toEqual(['github']);
  });

  it('are off in previews, which have addresses they can’t return to', () => {
    vi.stubEnv('VERCEL_ENV', 'preview');
    expect(providerCredentials()).toEqual({});
  });
});

describe('a limit on attempts', () => {
  it('can be raised, and is the usual one when empty', () => {
    vi.stubEnv('AUTH_EMAIL_LIMIT', '1000');
    expect(attemptLimit('AUTH_EMAIL_LIMIT', 5)).toBe(1000);
    vi.stubEnv('AUTH_EMAIL_LIMIT', '');
    expect(attemptLimit('AUTH_EMAIL_LIMIT', 5)).toBe(5);
  });
});
