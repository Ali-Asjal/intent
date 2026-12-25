import { afterAll, describe, expect, it, vi } from 'vitest';
import { GET as getGoals } from '@/app/api/v1/goals/route';
import { getAuth } from '@/server/auth/auth';
import { db } from '@/server/db/client';
import {
  authRequest,
  call,
  confirm,
  createGuest,
  createMember,
  deleteUsers,
  memberPassword,
  newEmail,
  signInMember,
  signUp,
} from './helpers';
import { mailTo, tokenIn } from './mail';

const ids: string[] = [];
const emails: string[] = [];
const newPassword = 'another one for these tests';

async function newMember() {
  const member = await createMember();
  ids.push(member.id);
  return member;
}

/** An account whose address nobody has confirmed. */
async function newUnconfirmed() {
  const email = newEmail();
  emails.push(email);
  expect((await signUp(email)).status).toBe(200);
  return email;
}

const post = (path: string, body: Record<string, unknown>) =>
  getAuth().handler(authRequest(path, { body }));
const signIn = (email: string, password: string) => post('/sign-in/email', { email, password });
const forgot = (email: string) => post('/request-password-reset', { email });
const reset = (token: string, password = newPassword) =>
  post('/reset-password', { token, newPassword: password });
const codeOf = async (response: Response) => ((await response.json()) as { code?: string }).code;
const works = async (cookie: string) => (await call(getGoals, { cookie })).status === 200;

async function resetToken(email: string) {
  expect((await forgot(email)).status).toBe(200);
  return tokenIn((await mailTo(email)).at(-1));
}

afterAll(async () => {
  await deleteUsers(ids);
  await db().user.deleteMany({ where: { email: { in: emails } } });
  await db().$disconnect();
});

describe('confirming an address', () => {
  it('is needed before signing in, which sends a new link', async () => {
    const email = await newUnconfirmed();
    const refused = await signIn(email, memberPassword);
    expect(refused.status).toBe(403);
    expect(await codeOf(refused)).toBe('EMAIL_NOT_VERIFIED');
    expect(refused.headers.getSetCookie()).toEqual([]);

    const messages = await mailTo(email);
    expect(messages.map((message) => message.subject)).toEqual(
      Array(2).fill('Confirm your email address for Intent'),
    );
    const confirmed = await confirm(tokenIn(messages[1]));
    expect(confirmed.status).toBe(200);
    // Whoever pressed the button may not be who chose the password.
    expect(confirmed.headers.getSetCookie()).toEqual([]);
    expect((await signIn(email, memberPassword)).status).toBe(200);
  });

  it('says nothing about an unconfirmed account to someone with the wrong password', async () => {
    const email = await newUnconfirmed();
    const wrong = await signIn(email, 'not the password');
    const unknown = await signIn(newEmail(), 'not the password');
    expect([wrong.status, await wrong.json()]).toEqual([unknown.status, await unknown.json()]);
    expect(await mailTo(email)).toHaveLength(1);
  });

  it('takes no link that was changed', async () => {
    const email = await newUnconfirmed();
    const token = tokenIn((await mailTo(email))[0]);
    const response = await confirm(`${token.slice(0, -4)}AAAA`);
    expect(response.status).toBe(401);
    expect((await signIn(email, memberPassword)).status).toBe(403);
  });

  it('can be asked for again, with the same answer for any address', async () => {
    const waiting = await newUnconfirmed();
    const { email: confirmed } = await newMember();
    const unknown = newEmail();
    const before = (await mailTo(confirmed)).length;

    const answers = [];
    for (const email of [waiting, confirmed, unknown]) {
      const response = await post('/send-verification-email', { email });
      answers.push([response.status, await response.json()]);
    }
    expect(answers).toEqual(Array(3).fill([200, { status: true }]));
    expect(await mailTo(waiting)).toHaveLength(2);
    expect(await mailTo(confirmed)).toHaveLength(before);
    expect(await mailTo(unknown)).toEqual([]);
  });
});

describe('choosing a new password', () => {
  it('replaces the old one and ends every sign-in', async () => {
    const { email, cookie } = await newMember();
    const other = await signInMember(email);
    expect(await works(cookie)).toBe(true);

    const response = await reset(await resetToken(email));
    expect(response.status).toBe(200);
    expect(response.headers.getSetCookie()).toEqual([]);
    expect(await works(cookie)).toBe(false);
    expect(await works(other.cookie)).toBe(false);
    expect((await signIn(email, memberPassword)).status).toBe(401);
    expect((await signIn(email, newPassword)).status).toBe(200);
  });

  it('gives the same answer whether or not an address has an account', async () => {
    const { email } = await newMember();
    const unknown = newEmail();
    const answers = [];
    for (const one of [email, unknown]) {
      const response = await forgot(one);
      answers.push([response.status, await response.json()]);
    }
    expect(answers[0]).toEqual(answers[1]);
    expect((await mailTo(email)).at(-1)?.subject).toBe('Choose a new password for Intent');
    expect(await mailTo(unknown)).toEqual([]);
  });

  it('works once, and takes every other link with it', async () => {
    const { email } = await newMember();
    const first = await resetToken(email);
    const second = await resetToken(email);
    expect(second).not.toBe(first);

    expect((await reset(second)).status).toBe(200);
    for (const used of [first, second]) {
      const response = await reset(used, 'a third password');
      expect(response.status).toBe(400);
      expect(await codeOf(response)).toBe('INVALID_TOKEN');
    }
    expect((await signIn(email, newPassword)).status).toBe(200);
  });

  it('stops working after an hour', async () => {
    const { id, email } = await newMember();
    const token = await resetToken(email);
    const { expiresAt } = await db().verification.findFirstOrThrow({ where: { value: id } });
    const minutes = (expiresAt.getTime() - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(58);
    expect(minutes).toBeLessThanOrEqual(60);

    await db().verification.updateMany({ where: { value: id }, data: { expiresAt: new Date(0) } });
    expect((await reset(token)).status).toBe(400);
    expect((await signIn(email, memberPassword)).status).toBe(200);
  });

  it('refuses a short password, and leaves the link working', async () => {
    const { email } = await newMember();
    const token = await resetToken(email);
    expect((await reset(token, 'seven77')).status).toBe(400);
    expect((await reset(token)).status).toBe(200);
  });

  it('gives an address back to its owner when someone else signed up with it', async () => {
    const email = await newUnconfirmed();
    expect((await reset(await resetToken(email))).status).toBe(200);

    expect((await signIn(email, memberPassword)).status).toBe(401);
    expect((await signIn(email, newPassword)).status).toBe(200);
  });

  it('sends nothing to a guest, whose address is made up', async () => {
    const guest = await createGuest();
    ids.push(guest.id);
    const { email } = await db().user.findUniqueOrThrow({ where: { id: guest.id } });
    expect((await forgot(email)).status).toBe(200);
    expect(await mailTo(email)).toEqual([]);
  });
});

describe('what is logged', () => {
  it('never has an address, a token or a link', async () => {
    const lines: string[] = [];
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((level) =>
      vi.spyOn(console, level).mockImplementation((...parts: unknown[]) => {
        lines.push(parts.map(String).join(' '));
      }),
    );

    const email = await newUnconfirmed();
    await signUp(email);
    await signIn(email, memberPassword);
    await forgot(newEmail());
    const token = await resetToken(email);
    await reset(token);
    await reset(token);
    for (const spy of spies) spy.mockRestore();

    const logged = lines.join('\n');
    expect(logged).not.toContain('@example.test');
    expect(logged).not.toContain(token);
    expect(logged).not.toContain('token=');
  });
});
