import { afterAll, describe, expect, it } from 'vitest';
import { GET as exportAccount } from '@/app/api/v1/account/route';
import { DELETE as deleteGoal, PATCH as updateGoal } from '@/app/api/v1/goals/[goalId]/route';
import { GET as getGoals, POST as createGoal } from '@/app/api/v1/goals/route';
import { getAuth } from '@/server/auth/auth';
import { db } from '@/server/db/client';
import {
  authRequest,
  call,
  createMember,
  deleteUsers,
  memberPassword,
  newEmail,
  signInMember,
} from './helpers';
import { mailTo } from './mail';

const ids: string[] = [];

async function newMember(email?: string) {
  const member = await createMember(email);
  ids.push(member.id);
  return member;
}

const signUp = (body: Record<string, unknown>) =>
  getAuth().handler(authRequest('/sign-up/email', { body }));

const signIn = (body: Record<string, unknown>) =>
  getAuth().handler(authRequest('/sign-in/email', { body }));

const titles = async (cookie: string) => {
  const { goals } = (await (await call(getGoals, { cookie })).json()) as {
    goals: { title: string }[];
  };
  return goals.map((goal) => goal.title);
};

async function addGoal(cookie: string, title: string) {
  const response = await call(createGoal, { cookie, method: 'POST', body: { title } });
  expect(response.status).toBe(201);
  return ((await response.json()) as { id: string }).id;
}

afterAll(async () => {
  await deleteUsers(ids);
  await db().$disconnect();
});

describe('creating an account with an email address', () => {
  it('opens an empty account that is not a guest, once the address is confirmed', async () => {
    const { id, cookie } = await newMember();

    expect(await titles(cookie)).toEqual([]);
    const user = await db().user.findUniqueOrThrow({ where: { id } });
    expect(user.isAnonymous).not.toBe(true);
    expect(user.emailVerified).toBe(true);
  });

  it('keeps the password only as a hash, and never sends it back', async () => {
    const { id, cookie } = await newMember();

    const [account, ...others] = await db().account.findMany({ where: { userId: id } });
    expect(others).toEqual([]);
    expect(account?.providerId).toBe('credential');
    expect(account?.password).toBeTruthy();
    expect(account?.password).not.toContain(memberPassword);
    const exported = await (await call(exportAccount, { cookie })).text();
    expect(exported).not.toContain(account?.password);
  });

  it('tells only the owner of an address that it has an account, and leaves that one alone', async () => {
    const { email } = await newMember();
    const other = newEmail();
    const shapes = [];
    for (const one of [other, email, email.toUpperCase()]) {
      const response = await signUp({ name: 'Eve', email: one, password: 'another password' });
      expect(response.status).toBe(200);
      expect(response.headers.getSetCookie()).toEqual([]);
      const { token, user } = (await response.json()) as { token: null; user: object };
      expect(user).toMatchObject({ name: 'Eve', email: one.toLowerCase(), emailVerified: false });
      shapes.push([token, Object.keys(user).sort()]);
    }
    expect(shapes[1]).toEqual(shapes[0]);
    expect(shapes[2]).toEqual(shapes[0]);

    expect((await mailTo(email)).slice(1).map((message) => message.subject)).toEqual(
      Array(2).fill('You already have an Intent account'),
    );
    expect((await signIn({ email, password: 'another password' })).status).toBe(401);
    await db().user.deleteMany({ where: { email: other } });
  });

  it.each([
    ['no name', { name: ' ' }],
    ['a very long name', { name: 'a'.repeat(81) }],
    ['a broken address', { email: 'ada@' }],
    ['a short password', { password: 'seven77' }],
    ['a very long password', { password: 'a'.repeat(129) }],
    ['a field nobody asked for', { isAnonymous: true }],
  ])('refuses %s, whatever the page allowed', async (_, change) => {
    const body = { name: 'Ada', email: newEmail(), password: memberPassword, ...change };
    const response = await signUp(body);
    expect(response.status).toBe(400);
    expect(await db().user.count({ where: { email: body.email } })).toBe(0);
  });
});

describe('signing in with an email address', () => {
  it('opens the same account on another device', async () => {
    const first = await newMember();
    await addGoal(first.cookie, 'Learn to sail');

    const second = await signInMember(first.email.toUpperCase());
    expect(second.id).toBe(first.id);
    expect(second.cookie).not.toBe(first.cookie);
    expect(await titles(second.cookie)).toEqual(['Learn to sail']);

    await addGoal(second.cookie, 'Buy a boat');
    expect(await titles(first.cookie)).toEqual(await titles(second.cookie));
    expect(await titles(first.cookie)).toHaveLength(2);
  });

  it('answers a wrong password and an unknown address alike', async () => {
    const { email } = await newMember();
    const answers = [];
    for (const body of [
      { email, password: 'not the password' },
      { email: newEmail(), password: memberPassword },
    ]) {
      const response = await signIn(body);
      expect(response.headers.getSetCookie()).toEqual([]);
      answers.push([response.status, await response.json()]);
    }
    expect(answers[0]).toEqual(answers[1]);
    expect(answers[0]?.[0]).toBe(401);
  });

  it('ends on one device without ending on the other', async () => {
    const first = await newMember();
    const second = await signInMember(first.email);

    const out = authRequest('/sign-out', { headers: { cookie: second.cookie } });
    expect((await getAuth().handler(out)).status).toBe(200);
    expect((await call(getGoals, { cookie: second.cookie })).status).toBe(401);
    expect((await call(getGoals, { cookie: first.cookie })).status).toBe(200);
  });
});

describe('two people with accounts', () => {
  it('cannot see, change or delete each other’s goals', async () => {
    const ada = await newMember();
    const eve = await newMember();
    const goalId = await addGoal(ada.cookie, 'Only for Ada');

    expect(await titles(eve.cookie)).toEqual([]);
    const asEve = { cookie: eve.cookie, params: { goalId } };
    const change = { ...asEve, method: 'PATCH', body: { title: 'Taken' } };
    expect((await call(updateGoal, change)).status).toBe(404);
    expect((await call(deleteGoal, { ...asEve, method: 'DELETE' })).status).toBe(404);
    expect(await (await call(exportAccount, { cookie: eve.cookie })).text()).not.toContain(goalId);

    expect(await titles(ada.cookie)).toEqual(['Only for Ada']);
  });
});
