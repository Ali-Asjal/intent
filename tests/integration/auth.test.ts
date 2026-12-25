import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getAuth } from '@/server/auth/auth';
import { db } from '@/server/db/client';
import { authRequest, newEmail } from './helpers';

const address = '192.0.2.77';
const limit = 3;
const emails: string[] = [];

function knownEmail() {
  const email = newEmail();
  emails.push(email);
  return email;
}

beforeAll(() => {
  // Set before anything creates `auth`, so that a raised local limit doesn't apply.
  process.env.AUTH_GUEST_LIMIT = String(limit);
  process.env.AUTH_EMAIL_LIMIT = String(limit);
});

afterAll(async () => {
  await db().rateLimit.deleteMany({ where: { key: { contains: address } } });
  await db().user.deleteMany({ where: { email: { in: emails } } });
  await db().user.deleteMany({ where: { sessions: { some: { ipAddress: address } } } });
  await db().$disconnect();
});

describe('signing in, and asking for mail, is rate limited by address', () => {
  it.each([
    ['as a guest', '/sign-in/anonymous', () => undefined, 200],
    [
      'with a new account',
      '/sign-up/email',
      () => ({ name: 'Ada', email: knownEmail(), password: 'only for these tests' }),
      200,
    ],
    [
      'with a password, which stops guessing',
      '/sign-in/email',
      () => ({ email: newEmail(), password: 'a guess' }),
      401,
    ],
    ['to choose a new password', '/request-password-reset', () => ({ email: newEmail() }), 200],
    ['to confirm an address again', '/send-verification-email', () => ({ email: newEmail() }), 200],
    [
      'with a guessed link',
      '/reset-password',
      () => ({ token: 'a guess', newPassword: 'only for these tests' }),
      400,
    ],
  ])('%s', async (_, path, body, allowed) => {
    const statuses: number[] = [];
    for (let attempt = 0; attempt <= limit; attempt += 1) {
      const request = authRequest(path, { address, body: body() });
      statuses.push((await getAuth().handler(request)).status);
    }

    expect(statuses).toEqual([...Array<number>(limit).fill(allowed), 429]);
  });
});
