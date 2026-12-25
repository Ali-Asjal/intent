import { afterAll, beforeAll, expect, it } from 'vitest';
import { getAuth } from '@/server/auth/auth';
import { db } from '@/server/db/client';
import { authRequest, memberPassword, newEmail } from './helpers';

beforeAll(() => {
  // Set before anything creates `auth`.
  for (const name of ['MAIL_OUTBOX', 'RESEND_API_KEY', 'MAIL_FROM']) process.env[name] = '';
});

afterAll(async () => {
  await db().$disconnect();
});

it.each([
  ['a new account', '/sign-up/email', { name: 'Ada', password: memberPassword }],
  ['signing in with a password', '/sign-in/email', { password: memberPassword }],
  ['a link for a new password', '/request-password-reset', {}],
  ['a link to confirm an address', '/send-verification-email', {}],
])('refuses %s where no mail can be sent', async (_, path, rest) => {
  const email = newEmail();
  const response = await getAuth().handler(authRequest(path, { body: { email, ...rest } }));
  expect(response.status).toBe(400);
  expect(response.headers.getSetCookie()).toEqual([]);
  expect(await db().user.count({ where: { email } })).toBe(0);
});

it('still lets guests in', async () => {
  const response = await getAuth().handler(authRequest('/sign-in/anonymous'));
  expect(response.status).toBe(200);
  const { user } = (await response.json()) as { user: { id: string } };
  await db().user.delete({ where: { id: user.id } });
});
