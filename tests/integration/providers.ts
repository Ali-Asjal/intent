import { expect, vi } from 'vitest';
import type { SignInProvider } from '@/contracts/sign-in';
import { getAuth } from '@/server/auth/auth';
import { authRequest, cookiesOf, newEmail } from './helpers';

export type Person = { id: string; email: string; verified?: boolean };

/** Every address handed out, for the test to delete afterwards. */
export const emails: string[] = [];

export function someone(change: Partial<Person> = {}): Person {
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

export function setUpProviders() {
  // Set before anything creates `auth`.
  for (const site of ['GOOGLE', 'GITHUB']) {
    process.env[`${site}_CLIENT_ID`] = `${site.toLowerCase()}-id`;
    process.env[`${site}_CLIENT_SECRET`] = 'only-for-this-test';
  }
}

export function answerAsProviders() {
  vi.stubGlobal('fetch', (input: RequestInfo | URL) => {
    const url = input instanceof Request ? input.url : String(input);
    return Promise.resolve(Response.json(answers(url, present)));
  });
}

/**
 * Goes to the other site and back, as a browser would: to sign in, or with the cookie of someone
 * signed in, to connect that site's account. `leftover` is a cookie to sign in
 * with instead, and `meanwhile` happens at the other site.
 */
export async function visit(
  provider: SignInProvider,
  person: Person,
  signedInAs?: string,
  { leftover = '', meanwhile }: { leftover?: string; meanwhile?: () => Promise<void> } = {},
) {
  present = person;
  const body = { provider, callbackURL: '/today', errorCallbackURL: '/' };
  const path = signedInAs ? '/link-social' : '/sign-in/social';
  const before = signedInAs ?? leftover;
  const headers: Record<string, string> = before ? { cookie: before } : {};
  const start = await getAuth().handler(authRequest(path, { body, headers }));
  expect(start.status).toBe(200);
  const { url } = (await start.json()) as { url: string };
  const asked = new URL(url);

  const back = new URL(asked.searchParams.get('redirect_uri') ?? '');
  back.searchParams.set('code', 'a-code');
  back.searchParams.set('state', asked.searchParams.get('state') ?? '');
  await meanwhile?.();
  const cookie = cookiesOf(start, before);
  const response = await getAuth().handler(new Request(back, { headers: { cookie } }));
  return { asked, back, response, to: response.headers.get('location') };
}
