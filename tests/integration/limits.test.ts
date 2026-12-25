import { afterAll, describe, expect, it } from 'vitest';
import { POST as postGoal, GET as getGoals } from '@/app/api/v1/goals/route';
import { changesPerMinute, mostPerAccount } from '@/domain/account/limits';
import { db } from '@/server/db/client';
import { createGoal, createMilestone } from '@/server/services/goals';
import { countChange } from '@/server/services/limits';
import { call, createGuest, deleteUsers } from './helpers';

const users: string[] = [];
const guest = async () => {
  const made = await createGuest();
  users.push(made.id);
  return made;
};

afterAll(async () => {
  await db().rateLimit.deleteMany({ where: { key: { in: users.map((id) => `api:${id}`) } } });
  await deleteUsers(users);
});

const goal = { title: 'Read', why: null, tag: null, color: 'indigo' as const, targetDate: null };

describe('how often an account can change things', () => {
  it('allows the usual number in a minute, then says how long to wait', async () => {
    const { id } = await guest();
    const start = Date.now();
    for (let change = 0; change < changesPerMinute; change += 1) {
      expect(await countChange(id, start)).toBeNull();
    }
    expect(await countChange(id, start + 20_000)).toBe(40);
    expect(await countChange(id, start + 60_000)).toBeNull();
  });

  it('counts requests that arrive together', async () => {
    const { id } = await guest();
    const now = Date.now();
    await Promise.all(Array.from({ length: 10 }, () => countChange(id, now)));
    const row = await db().rateLimit.findUnique({ where: { key: `api:${id}` } });
    expect(row?.count).toBe(10);
  });

  it('refuses changes over the limit, but not reading or another account', async () => {
    const [first, second] = [await guest(), await guest()];
    await db().rateLimit.create({
      data: {
        id: crypto.randomUUID(),
        key: `api:${first.id}`,
        count: changesPerMinute,
        lastRequest: BigInt(Date.now()),
      },
    });
    const body = { title: 'Read' };

    const refused = await call(postGoal, { cookie: first.cookie, method: 'POST', body });
    expect(refused.status).toBe(429);
    expect(Number(refused.headers.get('retry-after'))).toBeGreaterThan(0);
    expect((await call(getGoals, { cookie: first.cookie })).status).toBe(200);
    const other = await call(postGoal, { cookie: second.cookie, method: 'POST', body });
    expect(other.status).toBe(201);
  });
});

describe('how much an account can keep', () => {
  it('stops at the most goals, without affecting anyone else', async () => {
    const [full, other] = [await guest(), await guest()];
    const held = await db().goal.count({ where: { userId: full.id } });
    await db().goal.createMany({
      data: Array.from({ length: mostPerAccount.goals - held }, (_, position) => ({
        userId: full.id,
        title: 'Filler',
        color: 'indigo',
        position,
      })),
    });

    await expect(createGoal(full.id, goal)).rejects.toThrow('limit of 200 goals');
    await expect(createGoal(other.id, goal)).resolves.toBeDefined();
  });

  it('stops at the most milestones on one goal', async () => {
    const { id } = await guest();
    const { id: goalId } = await createGoal(id, goal);
    await db().milestone.createMany({
      data: Array.from({ length: 500 }, (_, position) => ({
        userId: id,
        goalId,
        title: 'Filler',
        position,
      })),
    });

    await expect(createMilestone(id, goalId, { title: 'One more', dueDate: null })).rejects.toThrow(
      'up to 500 milestones',
    );
  });
});
