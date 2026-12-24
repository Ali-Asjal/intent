import { afterEach, expect, it, vi } from 'vitest';

const pools: unknown[] = [];

vi.mock('@prisma/adapter-pg', () => ({
  PrismaPg: vi.fn(function (pool: unknown) {
    pools.push(pool);
  }),
}));

/** Loads the module as a build does for pages and again for API routes: each with its own classes. */
async function loadCopy() {
  vi.resetModules();
  vi.doMock('./generated/prisma/client', () => ({ PrismaClient: vi.fn(), Prisma: {} }));
  return import('./client');
}

afterEach(() => {
  vi.unstubAllEnvs();
});

it('shares one connection pool between copies of the module', async () => {
  vi.stubEnv('DATABASE_URL', 'postgres://localhost:1/unused');

  (await loadCopy()).db();
  (await loadCopy()).db();

  expect(pools).toHaveLength(2);
  expect(pools[1]).toBe(pools[0]);
});
