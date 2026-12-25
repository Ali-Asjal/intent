import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/server/db/client';
import { cookiesOf, createMember, signUp } from './helpers';
import { answerAsProviders, emails, setUpProviders, someone, visit } from './providers';

const accountsOf = async (email: string) => {
  const user = await db().user.findUnique({ where: { email }, include: { accounts: true } });
  return user?.accounts.map((account) => account.providerId).sort();
};

beforeAll(setUpProviders);
beforeEach(answerAsProviders);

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
    const { asked, back, response, to } = await visit(provider, person);

    expect(asked.origin).toBe(site);
    expect(asked.searchParams.get('client_id')).toBe(`${provider}-id`);
    expect(back.pathname).toBe(`/api/auth/callback/${provider}`);
    expect(to).toBe('/today');
    expect(cookiesOf(response)).toContain('session_token');

    expect((await visit(provider, person)).to).toBe('/today');
    expect(await accountsOf(person.email)).toEqual([provider]);
  });

  it('opens one account for the same address at both, once each has confirmed it', async () => {
    const person = someone();
    await visit('github', person);
    expect((await visit('google', { ...person, id: crypto.randomUUID() })).to).toBe('/today');
    expect(await accountsOf(person.email)).toEqual(['github', 'google']);
  });

  it.each(['google', 'github'] as const)(
    '%s does not open an account made with a password, whose address nobody confirmed',
    async (provider) => {
      const person = someone();
      await signUp(person.email);
      const { response, to } = await visit(provider, person);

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
      expect((await visit(provider, person)).to).toBe('/today');
      expect(await accountsOf(person.email)).toEqual(['credential', provider]);
    },
  );

  it('does not open an account for an address that the site has not confirmed', async () => {
    const person = someone();
    await visit('google', person);
    const impostor = { ...person, id: crypto.randomUUID(), verified: false };

    expect((await visit('github', impostor)).to).toBe('/?error=account_not_linked');
    expect(await accountsOf(person.email)).toEqual(['google']);
  });
});
