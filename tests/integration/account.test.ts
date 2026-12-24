import { afterAll, describe, expect, it } from 'vitest';
import { GET as cleanUp } from '@/app/api/cron/clean-up/route';
import { DELETE as deleteAccount, GET as exportAccount } from '@/app/api/v1/account/route';
import { GET as getGoals } from '@/app/api/v1/goals/route';
import { accountExportSchema } from '@/contracts/account';
import { db } from '@/server/db/client';
import { cleanUp as removeOldData } from '@/server/services/account';
import { call, createGuest, deleteUsers, origin } from './helpers';

type Guest = Awaited<ReturnType<typeof createGuest>>;
const guests: Guest[] = [];
const secret = 'only-for-this-test';

async function newGuest(timeZone?: string) {
  const guest = await createGuest(timeZone);
  guests.push(guest);
  return guest;
}

afterAll(async () => {
  await deleteUsers(guests.map((guest) => guest.id));
  await db().$disconnect();
});

const left = async (userId: string) => {
  const where = { userId };
  const counts = await Promise.all([
    db().user.count({ where: { id: userId } }),
    db().session.count({ where }),
    db().goal.count({ where }),
    db().milestone.count({ where }),
    db().timeBlock.count({ where }),
    db().blockSeries.count({ where }),
    db().focusSession.count({ where }),
    db().sessionSegment.count({ where: { focusSession: { userId } } }),
  ]);
  return counts.reduce((sum, count) => sum + count, 0);
};

describe('an account', () => {
  it('can be exported, with only its own data', async () => {
    const mine = await newGuest('Europe/London');
    const other = await newGuest('Europe/London');
    const response = await call(exportAccount, { cookie: mine.cookie });

    expect(response.headers.get('content-disposition')).toContain('attachment');
    expect(response.headers.get('cache-control')).toBe('no-store');
    const text = await response.text();
    const data = accountExportSchema.parse(JSON.parse(text));
    expect(data.goals).toHaveLength(2);
    expect(data.repeats.length).toBeGreaterThan(0);
    expect(data.sessions[0]?.segments).toHaveLength(1);
    expect(text).not.toContain(other.id);
  });

  it('can be deleted with everything in it, leaving others alone', async () => {
    const mine = await newGuest('Europe/London');
    const other = await newGuest('Europe/London');
    const before = await left(other.id);
    const evil = { origin: 'https://evil.example' };

    expect((await call(deleteAccount, { method: 'DELETE' })).status).toBe(401);
    const crossSite = { cookie: mine.cookie, method: 'DELETE', headers: evil };
    expect((await call(deleteAccount, crossSite)).status).toBe(403);
    expect((await call(deleteAccount, { cookie: mine.cookie, method: 'DELETE' })).status).toBe(204);

    expect(await left(mine.id)).toBe(0);
    expect(await left(other.id)).toBe(before);
    expect((await call(getGoals, { cookie: mine.cookie })).status).toBe(401);
  });
});

describe('the daily clean-up', () => {
  const run = (authorization?: string) =>
    cleanUp(
      new Request(`${origin}/api/cron/clean-up`, {
        headers: authorization ? { authorization } : {},
      }),
    );

  it('needs its secret', async () => {
    delete process.env.CRON_SECRET;
    expect((await run('Bearer undefined')).status).toBe(401);
    expect((await run('Bearer ')).status).toBe(401);
    process.env.CRON_SECRET = secret;
    expect((await run()).status).toBe(401);
    expect((await run('Bearer wrong')).status).toBe(401);
  });

  it('removes guests after a day, but no one else', async () => {
    // Long ago, so that only these guests are old enough. The real date would also clear the
    // guests of whoever runs this on their own database.
    const now = new Date('2000-01-10T12:00:00Z');
    const arrived = async (date: string, isAnonymous = true) => {
      const { id } = await newGuest();
      await db().user.update({ where: { id }, data: { createdAt: new Date(date), isAnonymous } });
      return id;
    };
    const old = await arrived('2000-01-09T11:59:00Z');
    const recent = await arrived('2000-01-09T12:01:00Z');
    const member = await arrived('2000-01-01T00:00:00Z', false);

    expect(await removeOldData(now)).toEqual({ guests: 1 });
    expect(await left(old)).toBe(0);
    expect(await left(recent)).toBeGreaterThan(0);
    expect(await left(member)).toBeGreaterThan(0);
  });
});
