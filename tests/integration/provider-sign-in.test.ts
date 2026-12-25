import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SignInProvider } from '@/contracts/sign-in';
import { getAuth } from '@/server/auth/auth';
import { db } from '@/server/db/client';
import { authRequest, cookiesOf, createMember, newEmail, signUp } from './helpers';

type Person = { id: string; email: string; verified?: boolean };

const emails: string[] = [];

function someone(change: Partial<Person> = {}): Person {
  const person = { id: crypto.randomUUID(), email: newEmail(), verified: true, ...change };
  emails.push(person.email);
  return person;
}

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

/** What Google and GitHub would answer about this person. Nothing leaves the machine. */
function answers(url: string, { id, email, verified }: Person): unknown {
  switch (url) {
    case 'https://oauth2.googleapis.com/token': {
      const claims = { sub: id, email, email_verified: verified, name: 'Ada' };
      const idToken = `${encode({ alg: 'RS256' })}.${encode(claims)}.signature`;
      return { access_token: 'google', token_type: 'Bearer', id_token: idToken };
    }
    case 'https://github.com/login/oauth/access_token':
      return { access_token: 'github', token_type: 'bearer' };
    case 'https://api.github.com/user':
      return { id, login: 'ada', name: 'Ada', email };
    case 'https://api.github.com/user/emails':
      return [{ email, primary: true, verified }];
    default:
      throw new Error(`Unexpected request to ${url}`);
  }
}

let present: Person;

/** Goes to the other site and back, as a browser would. */
async function continueWith(provider: SignInProvider, person: Person) {
  present = person;
  const body = { provider, callbackURL: '/today', errorCallbackURL: '/' };
  const start = await getAuth().handler(authRequest('/sign-in/social', { body }));
  expect(start.status).toBe(200);
  const { url } = (await start.json()) as { url: string };
  const asked = new URL(url);

  const back = new URL(asked.searchParams.get('redirect_uri') ?? '');
  back.searchParams.set('code', 'a-code');
  back.searchParams.set('state', asked.searchParams.get('state') ?? '');
  const response = await getAuth().handler(
    new Request(back, { headers: { cookie: cookiesOf(start) } }),
  );
  return { asked, back, response, to: response.headers.get('location') };
}

const accountsOf = async (email: string) => {
  const user = await db().user.findUnique({ where: { email }, include: { accounts: true } });
  return user?.accounts.map((account) => account.providerId).sort();
};

beforeAll(() => {
  // Set before anything creates `auth`.
  for (const site of ['GOOGLE', 'GITHUB']) {
    process.env[`${site}_CLIENT_ID`] = `${site.toLowerCase()}-id`;
    process.env[`${site}_CLIENT_SECRET`] = 'only-for-this-test';
  }
});

beforeEach(() => {
  vi.stubGlobal('fetch', (input: RequestInfo | URL) => {
    const url = input instanceof Request ? input.url : String(input);
    return Promise.resolve(Response.json(answers(url, present)));
  });
});

afterAll(async () => {
  vi.unstubAllGlobals();
  await db().user.deleteMany({ where: { email: { in: emails } } });
  await db().$disconnect();
});

describe('signing in through another site', () => {
  it.each([
    ['google', 'https://accounts.google.com'],
    ['github', 'https://github.com'],
  ] as const)('%s creates an account once, and opens it after that', async (provider, site) => {
    const person = someone();
    const { asked, back, response, to } = await continueWith(provider, person);

    expect(asked.origin).toBe(site);
    expect(asked.searchParams.get('client_id')).toBe(`${provider}-id`);
    expect(back.pathname).toBe(`/api/auth/callback/${provider}`);
    expect(to).toBe('/today');
    expect(cookiesOf(response)).toContain('session_token');

    expect((await continueWith(provider, person)).to).toBe('/today');
    expect(await accountsOf(person.email)).toEqual([provider]);
  });

  it('opens one account for the same address at both, once each has confirmed it', async () => {
    const person = someone();
    await continueWith('github', person);
    expect((await continueWith('google', { ...person, id: crypto.randomUUID() })).to).toBe(
      '/today',
    );
    expect(await accountsOf(person.email)).toEqual(['github', 'google']);
  });

  it.each(['google', 'github'] as const)(
    '%s does not open an account made with a password, whose address nobody confirmed',
    async (provider) => {
      const person = someone();
      await signUp(person.email);
      const { response, to } = await continueWith(provider, person);

      expect(to).toBe('/?error=account_not_linked');
      expect(cookiesOf(response)).not.toContain('session_token');
      expect(await accountsOf(person.email)).toEqual(['credential']);
    },
  );

  it.each(['google', 'github'] as const)(
    '%s opens an account made with a password once its address is confirmed',
    async (provider) => {
      const person = someone();
      await createMember(person.email);
      expect((await continueWith(provider, person)).to).toBe('/today');
      expect(await accountsOf(person.email)).toEqual(['credential', provider]);
    },
  );

  it('does not open an account for an address that the site has not confirmed', async () => {
    const person = someone();
    await continueWith('google', person);
    const impostor = { ...person, id: crypto.randomUUID(), verified: false };

    expect((await continueWith('github', impostor)).to).toBe('/?error=account_not_linked');
    expect(await accountsOf(person.email)).toEqual(['google']);
  });
});
