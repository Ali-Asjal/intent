import { afterAll, describe, expect, it } from 'vitest';
import { getAuth } from '@/server/auth/auth';
import { db } from '@/server/db/client';
import { signInRequest } from './helpers';

const address = '192.0.2.77';

afterAll(async () => {
  await db().rateLimit.deleteMany({ where: { key: { contains: address } } });
  await db().user.deleteMany({ where: { sessions: { some: { ipAddress: address } } } });
  await db().$disconnect();
});

describe('guest sign-in', () => {
  it('is rate limited by address', async () => {
    // Set here, before anything creates `auth`, so a raised local limit doesn't apply.
    const limit = 3;
    process.env.AUTH_GUEST_LIMIT = String(limit);
    const statuses: number[] = [];
    for (let attempt = 0; attempt <= limit; attempt += 1) {
      statuses.push((await getAuth().handler(signInRequest(address))).status);
    }

    expect(statuses.at(0)).toBe(200);
    expect(statuses.at(-1)).toBe(429);
  });
});
