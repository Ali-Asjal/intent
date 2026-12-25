import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attemptLimit, mailSettings, providerCredentials } from './env';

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

describe('how mail is sent', () => {
  beforeEach(() => {
    vi.stubEnv('VERCEL', '');
    vi.stubEnv('BETTER_AUTH_URL', 'http://localhost:3000');
    vi.stubEnv('MAIL_OUTBOX', '.mail');
    vi.stubEnv('RESEND_API_KEY', 'a-key');
    vi.stubEnv('MAIL_FROM', 'Intent <hello@example.com>');
  });

  const throughResend = { kind: 'resend', key: 'a-key', from: 'Intent <hello@example.com>' };

  it('is to a folder on this machine, even with a key', () => {
    expect(mailSettings()).toEqual({ kind: 'outbox', folder: '.mail' });
  });

  it('is never to a folder on a real site, which would keep people’s links', () => {
    vi.stubEnv('BETTER_AUTH_URL', 'https://intent.example');
    expect(mailSettings()).toEqual(throughResend);
    vi.stubEnv('RESEND_API_KEY', '');
    expect(mailSettings()).toBeNull();

    vi.stubEnv('BETTER_AUTH_URL', 'http://localhost:3000');
    vi.stubEnv('VERCEL', '1');
    expect(mailSettings()).toBeNull();
  });

  it('needs both a key and a sender', () => {
    vi.stubEnv('MAIL_OUTBOX', '');
    expect(mailSettings()).toEqual(throughResend);
    vi.stubEnv('MAIL_FROM', '');
    expect(mailSettings()).toBeNull();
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
