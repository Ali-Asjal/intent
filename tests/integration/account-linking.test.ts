import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { DELETE as removeMethod } from '@/app/api/v1/account/sign-in-methods/[method]/route';
import { GET as listMethods } from '@/app/api/v1/account/sign-in-methods/route';
import type { SignInMethods } from '@/contracts/account-methods';
import type { SignInProvider } from '@/contracts/sign-in';
import { getAuth } from '@/server/auth/auth';
import { db } from '@/server/db/client';
import { authRequest, call, cookiesOf, createMember, deleteUsers, signInMember } from './helpers';
import {
  answerAsProviders,
  emails,
  setUpProviders,
  someone,
  visit,
  type Person,
} from './providers';

const ids: string[] = [];

async function newMember() {
  const member = await createMember();
  ids.push(member.id);
  return member;
}

async function joinWith(provider: SignInProvider, person: Person = someone()) {
  const { response, to } = await visit(provider, person);
  expect(to).toBe('/today');
  const user = await db().user.findUniqueOrThrow({ where: { email: person.email } });
  return { id: user.id, person, cookie: cookiesOf(response) };
}

/** Connects a site's account, and checks that it took. */
async function connect(provider: SignInProvider, cookie: string) {
  expect((await visit(provider, someone(), cookie)).to).toBe('/today');
}

const accountsOf = async (userId: string) =>
  (await db().account.findMany({ where: { userId } })).map((one) => one.providerId).sort();

const methods = async (cookie: string) =>
  (await (await call(listMethods, { cookie })).json()) as SignInMethods;

const remove = (cookie: string, method: string) =>
  call(removeMethod, { cookie, method: 'DELETE', params: { method } });

beforeAll(setUpProviders);
beforeEach(answerAsProviders);

afterAll(async () => {
  vi.unstubAllGlobals();
  await deleteUsers(ids);
  await db().user.deleteMany({ where: { email: { in: emails } } });
  await db().$disconnect();
});

/** Makes someone's sign-ins two days old. */
async function age(userId: string) {
  const createdAt = new Date(Date.now() - 2 * 24 * 60 * 60_000);
  await db().session.updateMany({ where: { userId }, data: { createdAt } });
}

describe('connecting another account', () => {
  it('takes one with a different address, which then opens the same account', async () => {
    const { id, cookie, email } = await newMember();
    const google = someone();
    const github = someone();

    expect((await visit('google', google, cookie)).to).toBe('/today');
    expect((await visit('github', github, cookie)).to).toBe('/today');

    expect(await accountsOf(id)).toEqual(['credential', 'github', 'google']);
    // Connecting changes nothing about who the account belongs to.
    expect((await db().user.findUniqueOrThrow({ where: { id } })).email).toBe(email);
    for (const [provider, person] of [
      ['google', google],
      ['github', github],
    ] as const) {
      const { response } = await visit(provider, person);
      const session = await getAuth().api.getSession({
        headers: new Headers({ cookie: cookiesOf(response) }),
      });
      expect(session?.user.id).toBe(id);
    }
  });

  it('is refused for an address that the other site has not confirmed', async () => {
    const { id, cookie } = await newMember();

    const { to } = await visit('github', someone({ verified: false }), cookie);

    expect(to).toBe('/?error=unable_to_link_account');
    expect(await accountsOf(id)).toEqual(['credential']);
  });

  it('is refused for an account that opens someone else’s', async () => {
    const theirs = await joinWith('google');
    const { id, cookie } = await newMember();

    const { to } = await visit('google', theirs.person, cookie);

    expect(to).toBe('/?error=account_already_linked_to_different_user');
    expect(await accountsOf(id)).toEqual(['credential']);
    expect(await accountsOf(theirs.id)).toEqual(['google']);
  });

  it('asks for a sign-in from the last day', async () => {
    const { id, cookie } = await newMember();
    await age(id);
    const body = { provider: 'google', callbackURL: '/today' };

    const request = authRequest('/link-social', { body, headers: { cookie } });
    const response = await getAuth().handler(request);

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: 'SESSION_NOT_FRESH' });
  });

  it('is refused with a token handed over by the browser', async () => {
    const { cookie } = await newMember();
    const body = { provider: 'google', idToken: { token: 'made up' } };

    const request = authRequest('/link-social', { body, headers: { cookie } });

    expect((await getAuth().handler(request)).status).toBe(400);
  });
});

describe('removing a way to sign in', () => {
  it('works down to the last one, which stays', async () => {
    const { id, cookie, person } = await joinWith('github');
    await connect('google', cookie);

    expect((await methods(cookie)).email).toBe(person.email);
    expect((await remove(cookie, 'github')).status).toBe(204);
    expect(await accountsOf(id)).toEqual(['google']);

    expect((await remove(cookie, 'google')).status).toBe(409);
    expect(await accountsOf(id)).toEqual(['google']);
    const state = (await methods(cookie)).methods.find((one) => one.method === 'google');
    expect(state).toMatchObject({ linked: true, removable: false });
  });

  it('leaves one even when two are removed at once', async () => {
    const { id, cookie } = await joinWith('github');
    await connect('google', cookie);

    const answers = await Promise.all([remove(cookie, 'github'), remove(cookie, 'google')]);

    expect(answers.map((one) => one.status).sort()).toEqual([204, 409]);
    expect(await accountsOf(id)).toHaveLength(1);
  });

  it('takes a password away, so that it no longer signs in', async () => {
    const { id, cookie, email } = await newMember();
    await connect('google', cookie);

    expect((await remove(cookie, 'password')).status).toBe(204);

    expect(await accountsOf(id)).toEqual(['google']);
    await expect(signInMember(email)).rejects.toThrow('401');
  });

  it('asks for a sign-in from the last day', async () => {
    const { id, cookie } = await joinWith('github');
    await connect('google', cookie);
    await age(id);

    expect((await remove(cookie, 'github')).status).toBe(403);
    expect(await accountsOf(id)).toEqual(['github', 'google']);
  });

  it('touches only the account of whoever asks', async () => {
    const theirs = await joinWith('google');
    const { cookie } = await newMember();

    expect((await remove(cookie, 'google')).status).toBe(404);
    expect((await remove(cookie, 'twitter')).status).toBe(404);
    expect((await call(listMethods, {})).status).toBe(401);
    expect(await accountsOf(theirs.id)).toEqual(['google']);
  });

  it('cannot be done around the check', async () => {
    const { cookie } = await joinWith('github');
    const request = authRequest('/unlink-account', {
      body: { accountId: 'any' },
      headers: { cookie },
    });

    expect((await getAuth().handler(request)).status).toBe(404);
  });
});
