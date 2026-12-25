import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as getGoals } from '@/app/api/v1/goals/route';
import type { SignInProvider } from '@/contracts/sign-in';
import { getAuth } from '@/server/auth/auth';
import { db } from '@/server/db/client';
import { cleanUp } from '@/server/services/account';
import {
  authRequest,
  call,
  cookiesOf,
  createGuest,
  createMember,
  deleteUsers,
  memberPassword,
  newEmail,
  signInMember,
} from './helpers';
import { mailTo, tokenIn } from './mail';
import { answerAsProviders, emails, setUpProviders, someone, visit } from './providers';

const ids: string[] = [];

/** A guest with the sample goals and week. */
async function newGuest() {
  const guest = await createGuest('Europe/London');
  ids.push(guest.id);
  return guest;
}

const madeBy = async (userId: string) => ({
  goals: (await db().goal.findMany({ where: { userId }, orderBy: { id: 'asc' } })).map((g) => g.id),
  blocks: await db().timeBlock.count({ where: { userId } }),
  repeats: await db().blockSeries.count({ where: { userId } }),
  sessions: await db().focusSession.count({ where: { userId } }),
});

const userOf = (id: string) => db().user.findUniqueOrThrow({ where: { id } });

const signedInAs = async (cookie: string) =>
  (await getAuth().api.getSession({ headers: new Headers({ cookie }) }))?.user.id;

function post(path: string, body: Record<string, unknown>, cookie?: string) {
  const headers: Record<string, string> = cookie ? { cookie } : {};
  return getAuth().handler(authRequest(path, { body, headers }));
}

async function ask(cookie: string, email: string) {
  emails.push(email);
  const body = { name: 'Ada', email, password: memberPassword };
  return post('/upgrade-guest/email', body, cookie);
}

const confirmWith = async (email: string, cookie?: string) =>
  post('/upgrade-guest/confirm', { token: tokenIn((await mailTo(email)).at(-1)) }, cookie);

beforeAll(setUpProviders);
beforeEach(answerAsProviders);

afterAll(async () => {
  vi.unstubAllGlobals();
  await deleteUsers(ids);
  await db().user.deleteMany({ where: { email: { in: emails } } });
  await db().$disconnect();
});

describe.each(['google', 'github'] as const)('a guest who connects %s', (provider) => {
  it('keeps everything in a permanent account that the site then opens', async () => {
    const { id, cookie } = await newGuest();
    const before = await madeBy(id);
    expect(before.goals.length).toBeGreaterThan(0);
    const person = someone();

    expect((await visit(provider, person, cookie)).to).toBe('/today');

    expect(await userOf(id)).toMatchObject({
      isAnonymous: false,
      email: person.email,
      emailVerified: true,
      name: 'Ada',
    });
    expect(await madeBy(id)).toEqual(before);
    expect(await signedInAs(cookie)).toBe(id);
    expect(await signedInAs(cookiesOf((await visit(provider, person)).response))).toBe(id);

    // The clean-up no longer takes it for a guest.
    await cleanUp(new Date(Date.now() + 25 * 60 * 60_000));
    expect(await madeBy(id)).toEqual(before);
  });
});

describe('a guest who has been one for over a day', () => {
  it('can still connect an account, having no way to sign in again', async () => {
    const { id, cookie } = await newGuest();
    const createdAt = new Date(Date.now() - 2 * 24 * 60 * 60_000);
    await db().session.updateMany({ where: { userId: id }, data: { createdAt } });

    expect((await visit('google', someone(), cookie)).to).toBe('/today');
    expect((await userOf(id)).isAnonymous).toBe(false);
  });
});

describe('a guest who connects an account that can’t be theirs alone', () => {
  const stillGuest = async (id: string) => {
    expect((await userOf(id)).isAnonymous).toBe(true);
    expect(await db().account.count({ where: { userId: id } })).toBe(0);
  };

  it.each<[string, SignInProvider]>([
    ['with a password', 'google'],
    ['with another site', 'github'],
  ])('is refused when the address has an account %s', async (kind, provider) => {
    const person = someone();
    if (kind === 'with a password') ids.push((await createMember(person.email)).id);
    else await visit('google', person);
    const { id, cookie } = await newGuest();

    const { to } = await visit(provider, { ...person, id: crypto.randomUUID() }, cookie);

    expect(to).toContain('?error=email_in_use&');
    await stillGuest(id);
  });

  it('is refused when the account already opens another', async () => {
    const person = someone();
    await visit('github', person);
    const { id, cookie } = await newGuest();

    const { to } = await visit('github', person, cookie);

    expect(to).toMatch(/error=(email_in_use|account_already_linked_to_different_user)/);
    await stillGuest(id);
  });

  it('is refused for an address that the site has not confirmed', async () => {
    const { id, cookie } = await newGuest();

    const { to } = await visit('github', someone({ verified: false }), cookie);

    expect(to).toContain('?error=email_not_verified&');
    await stillGuest(id);
  });
});

describe('a guest who asks to keep the account with an email address', () => {
  it('stays a guest until the address is confirmed, then keeps everything', async () => {
    const { id, cookie } = await newGuest();
    const before = await madeBy(id);
    const email = newEmail();

    expect((await ask(cookie, email)).status).toBe(200);

    // Nothing is held against the address yet.
    expect((await userOf(id)).isAnonymous).toBe(true);
    expect(await db().user.count({ where: { email } })).toBe(0);
    const pending = await db().verification.findMany({ where: { value: { contains: id } } });
    expect(JSON.stringify(pending)).not.toContain(memberPassword);

    const confirmed = await confirmWith(email, cookie);
    expect(await confirmed.json()).toEqual({ signedIn: true });
    expect(await userOf(id)).toMatchObject({ isAnonymous: false, email, emailVerified: true });
    expect(await madeBy(id)).toEqual(before);
    expect(await signedInAs(cookie)).toBe(id);
    expect((await signInMember(email)).id).toBe(id);
  });

  it('ends the guest’s sign-in when the link is confirmed somewhere else', async () => {
    const { id, cookie } = await newGuest();
    const email = newEmail();
    await ask(cookie, email);

    const confirmed = await confirmWith(email);

    expect(await confirmed.json()).toEqual({ signedIn: false });
    expect((await call(getGoals, { cookie })).status).toBe(401);
    expect((await signInMember(email)).id).toBe(id);
  });

  it('can use only the newest link, once', async () => {
    const { cookie } = await newGuest();
    const email = newEmail();
    await ask(cookie, email);
    const old = tokenIn((await mailTo(email)).at(-1));
    await ask(cookie, email);

    expect((await post('/upgrade-guest/confirm', { token: old }, cookie)).status).toBe(400);
    expect((await confirmWith(email, cookie)).status).toBe(200);
    expect((await confirmWith(email, cookie)).status).toBe(400);
  });

  it('answers alike for a taken address, and tells only its owner', async () => {
    const owner = await createMember();
    ids.push(owner.id);
    const { id, cookie } = await newGuest();

    const response = await ask(cookie, owner.email.toUpperCase());

    expect([response.status, await response.json()]).toEqual([200, { status: true }]);
    expect((await mailTo(owner.email)).at(-1)?.subject).toBe('You already have an Intent account');
    expect((await userOf(id)).isAnonymous).toBe(true);
  });

  it('is refused when the address was taken before the link was used', async () => {
    const { id, cookie } = await newGuest();
    const email = newEmail();
    await ask(cookie, email);
    const token = tokenIn((await mailTo(email)).at(-1));
    ids.push((await createMember(email)).id);

    const response = await post('/upgrade-guest/confirm', { token }, cookie);

    expect(await response.json()).toMatchObject({ code: 'EMAIL_IN_USE' });
    expect((await userOf(id)).isAnonymous).toBe(true);
  });

  it('is only for guests', async () => {
    const member = await createMember();
    ids.push(member.id);

    expect((await ask(member.cookie, newEmail())).status).toBe(400);
    expect((await post('/upgrade-guest/email', {})).status).toBe(400);
  });
});
