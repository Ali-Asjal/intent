import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { DELETE as deleteAccount } from '@/app/api/v1/account/route';
import { getAuth } from '@/server/auth/auth';
import { currentUser } from '@/server/auth/session';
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
} from './helpers';
import { answerAsProviders, emails, setUpProviders, someone, visit } from './providers';

const users: string[] = [];

const signIn = (path: string, cookie: string, body?: Record<string, unknown>) =>
  getAuth().handler(authRequest(path, { body, headers: { cookie } }));

const ways = {
  'as a guest': (cookie: string) => signIn('/sign-in/anonymous', cookie),
  'with a password': async (cookie: string) => {
    const { id, email } = await createMember();
    users.push(id);
    return signIn('/sign-in/email', cookie, { email, password: memberPassword });
  },
  'with Google': async (cookie: string) =>
    (await visit('google', someone(), undefined, { leftover: cookie })).response,
};

beforeAll(setUpProviders);
beforeEach(answerAsProviders);

afterAll(async () => {
  vi.unstubAllGlobals();
  await db().user.deleteMany({ where: { email: { in: emails } } });
  await deleteUsers(users);
  await db().$disconnect();
});

describe('a browser that still has the cookie of a deleted account', () => {
  it.each(Object.entries(ways))('stays signed in after signing in %s', async (_, signInAgain) => {
    const { id, cookie } = await createGuest();
    expect((await call(deleteAccount, { cookie, method: 'DELETE' })).status).toBe(204);

    const response = await signInAgain(cookie);
    const user = await currentUser(new Headers({ cookie: cookiesOf(response, cookie) }));

    expect(user).not.toBeNull();
    if (user) users.push(user.id);
    expect(user?.id).not.toBe(id);
  });

  it('stays signed in when the account is deleted while Google asks who they are', async () => {
    const { id, cookie } = await createGuest();
    const { response } = await visit('google', someone(), undefined, {
      leftover: cookie,
      meanwhile: () => deleteUsers([id]),
    });
    const user = await currentUser(new Headers({ cookie: cookiesOf(response, cookie) }));

    expect(user?.isGuest).toBe(false);
  });

  it('can continue as a guest again once the first guest was cleaned up', async () => {
    const { id, cookie } = await createGuest();
    await db().user.update({ where: { id }, data: { createdAt: new Date(0) } });
    await cleanUp();

    const response = await ways['as a guest'](cookie);
    const user = await currentUser(new Headers({ cookie: cookiesOf(response, cookie) }));

    expect(user?.isGuest).toBe(true);
    if (user) users.push(user.id);
  });
});
