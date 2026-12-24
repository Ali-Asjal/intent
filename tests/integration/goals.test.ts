import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PUT as orderMilestones } from '@/app/api/v1/goals/[goalId]/milestones/order/route';
import { POST as addMilestone } from '@/app/api/v1/goals/[goalId]/milestones/route';
import { DELETE as removeGoal, PATCH as patchGoal } from '@/app/api/v1/goals/[goalId]/route';
import { PUT as orderGoals } from '@/app/api/v1/goals/order/route';
import { GET as getGoals, POST as postGoal } from '@/app/api/v1/goals/route';
import {
  DELETE as removeMilestone,
  PATCH as patchMilestone,
} from '@/app/api/v1/milestones/[milestoneId]/route';
import { goalListSchema, goalSchema, milestoneSchema } from '@/contracts/goals';
import { db } from '@/server/db/client';
import { call, createGuest, deleteUsers } from './helpers';

type Guest = Awaited<ReturnType<typeof createGuest>>;

let owner: Guest;
let other: Guest;

beforeAll(async () => {
  owner = await createGuest();
  other = await createGuest();
});

afterAll(async () => {
  await deleteUsers([owner.id, other.id]);
  await db().$disconnect();
});

const goalsOf = async ({ cookie }: Guest) =>
  goalListSchema.parse(await (await call(getGoals, { cookie })).json()).goals;

async function newGoal({ cookie }: Guest, title: string) {
  const response = await call(postGoal, { cookie, method: 'POST', body: { title } });
  expect(response.status).toBe(201);
  return goalSchema.parse(await response.json());
}

async function newMilestone({ cookie }: Guest, goalId: string, title: string) {
  const response = await call(addMilestone, {
    cookie,
    method: 'POST',
    body: { title },
    params: { goalId },
  });
  expect(response.status).toBe(201);
  return milestoneSchema.parse(await response.json());
}

const goalById = async (guest: Guest, id: string) =>
  (await goalsOf(guest)).find((goal) => goal.id === id);

describe('a new guest', () => {
  it('starts with sample goals of their own', async () => {
    const [mine, theirs] = await Promise.all([goalsOf(owner), goalsOf(other)]);

    expect(mine.length).toBeGreaterThan(0);
    expect(theirs.map((goal) => goal.id)).not.toContain(mine[0]?.id);
  });
});

describe('user isolation', () => {
  it('hides one user’s goals from another', async () => {
    const goal = await newGoal(owner, 'Private');

    expect(await goalById(other, goal.id)).toBeUndefined();
  });

  it('refuses every change to another user’s goal and milestones', async () => {
    const goal = await newGoal(owner, 'Mine');
    const milestone = await newMilestone(owner, goal.id, 'Step');
    const { cookie } = other;
    const goalId = goal.id;
    const milestoneId = milestone.id;

    const responses = await Promise.all([
      call(patchGoal, { cookie, method: 'PATCH', body: { title: 'Taken' }, params: { goalId } }),
      call(removeGoal, { cookie, method: 'DELETE', params: { goalId } }),
      call(addMilestone, { cookie, method: 'POST', body: { title: 'Extra' }, params: { goalId } }),
      call(orderMilestones, {
        cookie,
        method: 'PUT',
        body: { ids: [milestoneId] },
        params: { goalId },
      }),
      call(patchMilestone, {
        cookie,
        method: 'PATCH',
        body: { completed: true },
        params: { milestoneId },
      }),
      call(removeMilestone, { cookie, method: 'DELETE', params: { milestoneId } }),
    ]);

    expect(responses.map((response) => response.status)).toEqual([404, 404, 404, 404, 404, 404]);
    expect(await goalById(owner, goal.id)).toEqual({ ...goal, milestones: [milestone] });
  });

  it('refuses a reorder that names another user’s goal', async () => {
    const theirs = await goalsOf(other);
    const mine = await newGoal(owner, 'Not yours');
    const ids = [...theirs.map((goal) => goal.id), mine.id];

    const response = await call(orderGoals, {
      cookie: other.cookie,
      method: 'PUT',
      body: { status: 'ACTIVE', ids },
    });

    expect(response.status).toBe(400);
  });

  it('cannot link a milestone to another user’s goal, even in the database', async () => {
    const goal = await newGoal(owner, 'Guarded');

    await expect(
      db().milestone.create({
        data: { userId: other.id, goalId: goal.id, title: 'Sneaky', position: 0 },
      }),
    ).rejects.toThrow();
  });
});

describe('requests', () => {
  it('needs a signed-in user', async () => {
    expect((await call(getGoals)).status).toBe(401);
    expect((await call(postGoal, { method: 'POST', body: { title: 'x' } })).status).toBe(401);
  });

  it('refuses changes sent from another site', async () => {
    const response = await call(postGoal, {
      cookie: owner.cookie,
      method: 'POST',
      body: { title: 'Forged' },
      headers: { origin: 'https://example.com' },
    });

    expect(response.status).toBe(403);
  });

  it.each([
    ['an empty title', { title: '   ' }],
    ['an unknown field', { title: 'x', userId: 'someone' }],
    ['an impossible date', { title: 'x', targetDate: '2027-02-30' }],
    ['an unknown colour', { title: 'x', color: 'plaid' }],
    ['text that is not JSON', 'title=x'],
  ])('rejects %s', async (_name, body) => {
    const response = await call(postGoal, { cookie: owner.cookie, method: 'POST', body });

    expect(response.status).toBe(400);
  });
});

describe('goals and milestones', () => {
  it('keeps the chosen order', async () => {
    const goal = await newGoal(owner, 'Ordered');
    const first = await newMilestone(owner, goal.id, 'First');
    const second = await newMilestone(owner, goal.id, 'Second');

    const response = await call(orderMilestones, {
      cookie: owner.cookie,
      method: 'PUT',
      body: { ids: [second.id, first.id] },
      params: { goalId: goal.id },
    });

    expect(response.status).toBe(204);
    const saved = await goalById(owner, goal.id);
    expect(saved?.milestones.map((milestone) => milestone.title)).toEqual(['Second', 'First']);

    const active = (await goalsOf(owner)).filter((item) => item.status === 'ACTIVE');
    const ids = active.map((item) => item.id).reverse();
    await call(orderGoals, {
      cookie: owner.cookie,
      method: 'PUT',
      body: { status: 'ACTIVE', ids },
    });
    const reordered = (await goalsOf(owner)).filter((item) => item.status === 'ACTIVE');
    expect(reordered.map((item) => item.id)).toEqual(ids);
  });

  it('keeps the first completion time and can reopen a milestone', async () => {
    const goal = await newGoal(owner, 'Done twice');
    const { id } = await newMilestone(owner, goal.id, 'Step');
    const setCompleted = (completed: boolean) =>
      call(patchMilestone, {
        cookie: owner.cookie,
        method: 'PATCH',
        body: { completed },
        params: { milestoneId: id },
      });
    const completedAt = async () => (await goalById(owner, goal.id))?.milestones[0]?.completedAt;

    await setCompleted(true);
    const first = await completedAt();
    await setCompleted(true);
    expect(await completedAt()).toBe(first);
    await setCompleted(false);
    expect(await completedAt()).toBeNull();
  });

  it('moves a goal to the end of its new list and deletes its milestones with it', async () => {
    const goal = await newGoal(owner, 'Short lived');
    const { id } = await newMilestone(owner, goal.id, 'Step');
    const params = { goalId: goal.id };

    await call(patchGoal, {
      cookie: owner.cookie,
      method: 'PATCH',
      body: { status: 'PAUSED' },
      params,
    });
    expect((await goalsOf(owner)).at(-1)?.id).toBe(goal.id);

    // A change to one thing leaves the rest alone.
    await call(patchGoal, {
      cookie: owner.cookie,
      method: 'PATCH',
      body: { tag: 'Music' },
      params,
    });
    await call(patchGoal, {
      cookie: owner.cookie,
      method: 'PATCH',
      body: { status: 'ACTIVE' },
      params,
    });
    expect((await goalsOf(owner)).find((one) => one.id === goal.id)).toMatchObject({
      tag: 'Music',
      status: 'ACTIVE',
    });

    await call(removeGoal, { cookie: owner.cookie, method: 'DELETE', params });
    expect(await db().milestone.findUnique({ where: { id } })).toBeNull();
  });
});
