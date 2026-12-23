import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PATCH as patchBlock, DELETE as removeBlock } from '@/app/api/v1/blocks/[blockId]/route';
import { GET as getBlocks, POST as postBlock } from '@/app/api/v1/blocks/route';
import { GET as getGoals } from '@/app/api/v1/goals/route';
import { GET as getHorizon } from '@/app/api/v1/horizon/route';
import {
  DELETE as skipDay,
  PATCH as patchDay,
} from '@/app/api/v1/series/[seriesId]/occurrences/[date]/route';
import { DELETE as removeSeries, PATCH as patchSeries } from '@/app/api/v1/series/[seriesId]/route';
import { blockListSchema, type Block, type CreateBlock } from '@/contracts/blocks';
import { goalListSchema } from '@/contracts/goals';
import { horizonSchema } from '@/contracts/horizon';
import { DELETE as deleteGoal } from '@/app/api/v1/goals/[goalId]/route';
import {
  DELETE as deleteMilestone,
  PATCH as patchMilestone,
} from '@/app/api/v1/milestones/[milestoneId]/route';
import { db } from '@/server/db/client';
import { call, createGuest, deleteUsers, origin } from './helpers';

type Guest = Awaited<ReturnType<typeof createGuest>>;

const guests: Guest[] = [];

async function newGuest() {
  const guest = await createGuest();
  guests.push(guest);
  return guest;
}

let other: Guest;

beforeAll(async () => {
  other = await newGuest();
});

afterAll(async () => {
  await deleteUsers(guests.map((guest) => guest.id));
  await db().$disconnect();
});

const read = <Params>(
  handler: (request: Request, context: { params: Promise<Params> }) => Promise<Response>,
  { cookie }: Guest,
  path: string,
) =>
  handler(new Request(`${origin}/api/v1${path}`, { headers: { cookie } }), {
    params: Promise.resolve({} as Params),
  });

async function blocksOf(guest: Guest, from = '2026-12-21', to = '2027-01-17') {
  const response = await read(getBlocks, guest, `/blocks?from=${from}&to=${to}`);
  return blockListSchema.parse(await response.json()).blocks;
}

const add = ({ cookie }: Guest, body: CreateBlock) =>
  call(postBlock, { cookie, method: 'POST', body });

const editDay = ({ cookie }: Guest, block: Block, body: unknown) =>
  call(patchDay, {
    cookie,
    method: 'PATCH',
    body,
    params: { seriesId: block.seriesId ?? '', date: block.occurrenceDate ?? '' },
  });

const skip = ({ cookie }: Guest, block: Block) =>
  call(skipDay, {
    cookie,
    method: 'DELETE',
    params: { seriesId: block.seriesId ?? '', date: block.occurrenceDate ?? '' },
  });

const editFrom = ({ cookie }: Guest, block: Block, body: object) =>
  call(patchSeries, {
    cookie,
    method: 'PATCH',
    body: { from: block.occurrenceDate, ...body },
    params: { seriesId: block.seriesId ?? '' },
  });

const summary = (blocks: Block[]) =>
  blocks
    .map((block) => `${block.date} ${String(block.startMinute)} ${block.title}`)
    .sort((a, b) => a.localeCompare(b));

// 22 December 2026 is a Tuesday.
const weekly: CreateBlock = {
  title: 'Practise',
  date: '2026-12-22',
  startMinute: 540,
  durationMin: 60,
  repeat: 'weekly',
};

async function guestWithSeries() {
  const guest = await newGuest();
  await add(guest, weekly);
  const days = await blocksOf(guest);
  const [first, second, third, fourth] = days;
  if (!first || !second || !third || !fourth) throw new Error('Expected four weeks');
  return { guest, first, second, third, fourth };
}

describe('single days of a repeat', () => {
  it('changes, moves and skips one day without touching the others', async () => {
    const { guest, second, third } = await guestWithSeries();

    expect((await editDay(guest, second, { title: 'Review', date: '2026-12-31' })).status).toBe(
      204,
    );
    expect((await skip(guest, third)).status).toBe(204);

    expect(summary(await blocksOf(guest))).toEqual([
      '2026-12-22 540 Practise',
      '2026-12-31 540 Review',
      '2027-01-12 540 Practise',
    ]);
    // Neither the old day nor the skipped one can be changed again.
    expect((await skip(guest, third)).status).toBe(404);
    // Removing the changed day must not bring back the original.
    const moved = (await blocksOf(guest, '2026-12-31', '2026-12-31'))[0];
    await call(removeBlock, {
      cookie: guest.cookie,
      method: 'DELETE',
      params: { blockId: moved?.id ?? '' },
    });
    expect(await blocksOf(guest, '2026-12-29', '2026-12-31')).toEqual([]);
  });

  it('refuses a day the series does not fall on', async () => {
    const { guest, first } = await guestWithSeries();

    const response = await editDay(
      guest,
      { ...first, occurrenceDate: '2026-12-23' },
      { title: 'No' },
    );

    expect(response.status).toBe(404);
  });
});

describe('a day and all that follow', () => {
  it('splits the series and keeps later single-day changes', async () => {
    const { guest, second, third, fourth } = await guestWithSeries();
    await skip(guest, fourth);
    await editDay(guest, third, { title: 'Exam' });

    const response = await editFrom(guest, second, { startMinute: 600, durationMin: 30 });

    expect(response.status).toBe(204);
    expect(summary(await blocksOf(guest))).toEqual([
      '2026-12-22 540 Practise',
      '2026-12-29 600 Practise',
      '2027-01-05 540 Exam',
    ]);
  });

  it('leaves an already moved day where it is when only its time changes', async () => {
    const { guest, second } = await guestWithSeries();
    await editDay(guest, second, { date: '2026-12-31' });

    await editFrom(guest, second, { startMinute: 600, durationMin: 60 });

    expect(summary(await blocksOf(guest))).toEqual([
      '2026-12-22 540 Practise',
      '2026-12-31 600 Practise',
      '2027-01-05 600 Practise',
      '2027-01-12 600 Practise',
    ]);
  });

  it('moves the whole pattern, including skipped days', async () => {
    const { guest, first, third } = await guestWithSeries();
    await skip(guest, third);

    await editFrom(guest, first, { date: '2026-12-23' });

    expect(summary(await blocksOf(guest))).toEqual([
      '2026-12-23 540 Practise',
      '2026-12-30 540 Practise',
      '2027-01-13 540 Practise',
    ]);
  });

  it('removes a day and all that follow', async () => {
    const { guest, third } = await guestWithSeries();

    await call(
      (request: Request, context: { params: Promise<{ seriesId: string }> }) =>
        removeSeries(new Request(`${request.url}?from=2027-01-05`, request), context),
      { cookie: guest.cookie, method: 'DELETE', params: { seriesId: third.seriesId ?? '' } },
    );

    expect((await blocksOf(guest)).map((block) => block.date)).toEqual([
      '2026-12-22',
      '2026-12-29',
    ]);
  });
});

describe('blocks covering several days', () => {
  const trip: CreateBlock = {
    title: 'Trip',
    date: '2026-12-22',
    endDate: '2026-12-24',
    startMinute: null,
    durationMin: null,
  };

  async function guestWithTrip() {
    const guest = await newGuest();
    await add(guest, trip);
    const [block] = await blocksOf(guest);
    if (!block) throw new Error('Expected a block');
    const patch = (body: unknown) =>
      call(patchBlock, {
        cookie: guest.cookie,
        method: 'PATCH',
        body,
        params: { blockId: block.id },
      });
    return { guest, patch };
  }

  it('is found on every day it covers', async () => {
    const { guest } = await guestWithTrip();

    expect(await blocksOf(guest, '2026-12-24', '2026-12-24')).toMatchObject([
      { date: '2026-12-22', endDate: '2026-12-24' },
    ]);
    expect(await blocksOf(guest, '2026-12-25', '2026-12-25')).toEqual([]);
  });

  it('keeps its length when moved, and becomes one day when given a time', async () => {
    const { guest, patch } = await guestWithTrip();

    await patch({ date: '2026-12-29' });
    expect(await blocksOf(guest)).toMatchObject([{ date: '2026-12-29', endDate: '2026-12-31' }]);

    await patch({ startMinute: 540, durationMin: 60 });
    expect(await blocksOf(guest)).toMatchObject([{ date: '2026-12-29', endDate: null }]);
  });

  it.each([
    ['ends before it starts', { endDate: '2026-12-21' }],
    ['has a time', { startMinute: 540, durationMin: 60 }],
    ['repeats', { repeat: 'daily' }],
  ])('is refused when it %s', async (_name, change) => {
    const response = await call(postBlock, {
      cookie: other.cookie,
      method: 'POST',
      body: { ...trip, ...change },
    });

    expect(response.status).toBe(400);
  });
});

describe('tasks', () => {
  async function goalsOf({ cookie }: Guest) {
    return goalListSchema.parse(await (await call(getGoals, { cookie })).json()).goals;
  }

  async function guestWithTask() {
    const guest = await newGuest();
    const [goal, second] = await goalsOf(guest);
    if (!goal || !second) throw new Error('The sample data has changed');
    await add(guest, { ...weekly, repeat: 'none', kind: 'TASK', title: 'Write', goalId: goal.id });
    const [task] = await blocksOf(guest);
    if (!task) throw new Error('Expected a task');
    return { guest, goal, second, task };
  }

  const patch = ({ cookie }: Guest, { id }: Block, body: unknown) =>
    call(patchBlock, { cookie, method: 'PATCH', body, params: { blockId: id } });

  it('adds a new task to its goal as a milestone', async () => {
    const { guest, goal, task } = await guestWithTask();

    const added = (await goalsOf(guest))[0]?.milestones.at(-1);

    expect(added).toMatchObject({ id: task.milestoneId, title: 'Write' });
    expect(task.goalId).toBe(goal.id);
  });

  it('shares its title and completion with the milestone', async () => {
    const { guest, task } = await guestWithTask();
    await patch(guest, task, { title: 'Write the README' });
    await call(patchMilestone, {
      cookie: guest.cookie,
      method: 'PATCH',
      body: { completed: true },
      params: { milestoneId: task.milestoneId ?? '' },
    });

    const [after] = await blocksOf(guest);

    expect(after).toMatchObject({ title: 'Write the README', completed: true });
    expect((await goalsOf(guest))[0]?.milestones.at(-1)?.title).toBe('Write the README');
  });

  it('takes its milestone along to another goal', async () => {
    const { guest, goal, second, task } = await guestWithTask();

    await patch(guest, task, { goalId: second.id, milestoneId: null });

    const goals = await goalsOf(guest);
    const ids = (id: string) =>
      goals.find((one) => one.id === id)?.milestones.map((milestone) => milestone.id);
    expect(ids(second.id)).toContain(task.milestoneId);
    expect(ids(goal.id)).not.toContain(task.milestoneId);
  });

  it('needs a goal of the signed-in user', async () => {
    const { guest, goal } = await guestWithTask();

    const without = await add(guest, { ...weekly, kind: 'TASK' });
    const theirs = await add(other, { ...weekly, kind: 'TASK', goalId: goal.id });

    expect([without.status, theirs.status]).toEqual([400, 404]);
  });

  it('keeps a colour chosen by hand', async () => {
    const { guest, task } = await guestWithTask();

    await patch(guest, task, { color: 'orange' });

    expect((await blocksOf(guest))[0]).toMatchObject({ color: 'orange', goalColor: 'indigo' });
  });
});

describe('the next planned day of a milestone', () => {
  it('passes over days that are skipped, moved or gone by', async () => {
    const guest = await newGuest();
    const nextOn = async (today: string) => {
      const response = await read(getGoals, guest, `/goals?today=${today}`);
      const { goals } = goalListSchema.parse(await response.json());
      return goals[0]?.milestones.find((one) => one.title === 'Put it online');
    };
    const milestoneId = (await nextOn('2026-12-22'))?.id;
    expect((await nextOn('2026-12-22'))?.next).toBeNull();

    await add(guest, { ...weekly, milestoneId });
    const [first, second] = await blocksOf(guest);
    if (!first || !second) throw new Error('Expected two weeks');
    expect((await nextOn('2026-12-22'))?.next).toEqual({ date: '2026-12-22', startMinute: 540 });

    await skip(guest, first);
    await editDay(guest, second, { date: '2026-12-31', startMinute: 600, durationMin: 60 });
    expect((await nextOn('2026-12-22'))?.next).toEqual({ date: '2026-12-31', startMinute: 600 });
    expect((await nextOn('2027-01-01'))?.next).toEqual({ date: '2027-01-05', startMinute: 540 });
  });
});

describe('a weekly repeat', () => {
  it('can have weekdays of its own', async () => {
    const guest = await newGuest();
    expect((await add(guest, { ...weekly, weekdays: [5, 1] })).status).toBe(204);
    expect((await blocksOf(guest)).slice(0, 3).map((block) => block.date)).toEqual([
      '2026-12-25',
      '2026-12-28',
      '2027-01-01',
    ]);
    expect((await add(guest, { ...weekly, repeat: 'daily', weekdays: [1] })).status).toBe(400);
  });
});

describe('deleting goals and milestones', () => {
  async function guestWithEntries() {
    const guest = await newGuest();
    const { goals } = goalListSchema.parse(
      await (await call(getGoals, { cookie: guest.cookie })).json(),
    );
    const goal = goals[0];
    const milestone = goal?.milestones[1];
    if (!goal || !milestone) throw new Error('The sample data has changed');
    const once: CreateBlock = { ...weekly, repeat: 'none' };
    await add(guest, { ...once, title: 'Task', kind: 'TASK', milestoneId: milestone.id });
    await add(guest, { ...weekly, title: 'Practice', milestoneId: milestone.id });
    await add(guest, { ...once, title: 'Planning', goalId: goal.id });
    return { guest, goal, milestone };
  }

  const titles = async (guest: Guest) => [
    ...new Set((await blocksOf(guest)).map((block) => block.title)),
  ];

  it('takes a milestone’s entries off the calendar', async () => {
    const { guest, milestone } = await guestWithEntries();

    await call(deleteMilestone, {
      cookie: guest.cookie,
      method: 'DELETE',
      params: { milestoneId: milestone.id },
    });

    expect(await titles(guest)).toEqual(['Planning']);
  });

  it('takes the entries of a goal’s milestones with the goal, and unlinks the rest', async () => {
    const { guest, goal } = await guestWithEntries();

    await call(deleteGoal, {
      cookie: guest.cookie,
      method: 'DELETE',
      params: { goalId: goal.id },
    });

    expect(await blocksOf(guest)).toMatchObject([{ title: 'Planning', goalId: null }]);
  });

  it('does not bring back a skipped day of a repeat', async () => {
    const { guest, first, second } = await guestWithSeries();
    const { goals } = goalListSchema.parse(
      await (await call(getGoals, { cookie: guest.cookie })).json(),
    );
    const milestone = goals[0]?.milestones[1];
    await editDay(guest, first, { milestoneId: milestone?.id });
    await editDay(guest, second, { milestoneId: milestone?.id });
    await skip(guest, second);

    await call(deleteMilestone, {
      cookie: guest.cookie,
      method: 'DELETE',
      params: { milestoneId: milestone?.id ?? '' },
    });

    expect((await blocksOf(guest)).map((block) => block.date)).toEqual([
      '2027-01-05',
      '2027-01-12',
    ]);
  });
});

describe('every day of a repeat', () => {
  it('changes past and later days alike, keeping skipped days skipped', async () => {
    const { guest, first, second, third } = await guestWithSeries();
    await skip(guest, third);
    await editDay(guest, first, { title: 'Intro' });

    const response = await editFrom(guest, second, {
      all: true,
      startMinute: 600,
      durationMin: 60,
    });

    expect(response.status).toBe(204);
    expect(summary(await blocksOf(guest))).toEqual([
      '2026-12-22 600 Intro',
      '2026-12-29 600 Practise',
      '2027-01-12 600 Practise',
    ]);
  });

  it('moves them all by the same number of days', async () => {
    const { guest, second, third } = await guestWithSeries();
    await skip(guest, third);

    await editFrom(guest, second, { all: true, date: '2026-12-30' });

    expect(summary(await blocksOf(guest))).toEqual([
      '2026-12-23 540 Practise',
      '2026-12-30 540 Practise',
      '2027-01-13 540 Practise',
    ]);
  });
});

describe('a repeat on several weekdays', () => {
  it('says which, and only lets one day move at a time', async () => {
    const guest = await newGuest();
    await add(guest, { ...weekly, repeat: 'weekdays' });
    const [first] = await blocksOf(guest);
    if (!first) throw new Error('Expected a block');
    expect(first.weekdays).toEqual([1, 2, 3, 4, 5]);

    for (const all of [undefined, true]) {
      const response = await editFrom(guest, first, { all, date: '2026-12-23' });
      expect(response.status).toBe(400);
    }
    expect((await editDay(guest, first, { date: '2026-12-26' })).status).toBe(204);
  });
});

describe('two edits of the same day at once', () => {
  it('both succeed and add only one milestone', async () => {
    const { guest, second } = await guestWithSeries();
    const goalOf = async () =>
      goalListSchema.parse(await (await read(getGoals, guest, '/goals')).json()).goals[0];
    const goal = await goalOf();

    const change = { kind: 'TASK', goalId: goal?.id };
    const responses = await Promise.all([
      editDay(guest, second, change),
      editDay(guest, second, change),
    ]);

    expect(responses.map((response) => response.status)).toEqual([204, 204]);
    const after = await goalOf();
    expect(after?.milestones).toHaveLength((goal?.milestones.length ?? 0) + 1);
  });
});

describe('IDs made in the browser', () => {
  it('are used for a block and its new milestone, and are safe to send again', async () => {
    const guest = await newGuest();
    const goals = goalListSchema.parse(await (await read(getGoals, guest, '/goals')).json()).goals;
    const task: CreateBlock = {
      id: crypto.randomUUID(),
      newMilestoneId: crypto.randomUUID(),
      title: 'Write',
      kind: 'TASK',
      goalId: goals[0]?.id,
      date: '2026-12-22',
      startMinute: 540,
      durationMin: 60,
    };
    expect((await add(guest, task)).status).toBe(204);
    expect((await add(guest, task)).status).toBe(204);
    expect(await blocksOf(guest)).toMatchObject([
      { id: task.id, milestoneId: task.newMilestoneId },
    ]);

    // Someone else's ID is neither shown nor overwritten.
    expect((await add(other, { ...task, kind: 'EVENT', goalId: null })).status).toBe(404);
    expect((await blocksOf(guest))[0]?.title).toBe('Write');
  });

  it('name the series that following events move to', async () => {
    const { guest, first, second } = await guestWithSeries();
    const nextId = crypto.randomUUID();
    const change = { startMinute: 600, durationMin: 60 };
    expect((await editFrom(guest, second, { ...change, nextId })).status).toBe(204);
    expect((await blocksOf(guest)).map((block) => block.seriesId)).toEqual([
      first.seriesId,
      nextId,
      nextId,
      nextId,
    ]);

    const taken = await editFrom(guest, first, { title: 'No', nextId });
    expect(taken.status).toBe(404);
    // Nothing of the refused change is left.
    expect((await blocksOf(guest)).every((block) => block.title === 'Practise')).toBe(true);
  });
});

describe('ownership and validation', () => {
  it('refuses another user’s blocks, days, series and links', async () => {
    const { guest, first, second } = await guestWithSeries();
    await add(guest, { ...weekly, title: 'Once', repeat: 'none', date: '2026-12-23' });
    const once = (await blocksOf(guest)).find((block) => block.title === 'Once');
    const { goals } = goalListSchema.parse(
      await (await call(getGoals, { cookie: guest.cookie })).json(),
    );
    const goal = goals[0];
    await add(other, { ...weekly, title: 'Theirs', repeat: 'none' });
    const theirs = (await blocksOf(other))[0];
    const before = summary(await blocksOf(guest));
    const patch = (body: unknown, blockId: string) =>
      call(patchBlock, { cookie: other.cookie, method: 'PATCH', body, params: { blockId } });

    const responses = [
      await patch({ title: 'Mine now' }, once?.id ?? ''),
      await patch({ goalId: goal?.id }, theirs?.id ?? ''),
      await patch({ milestoneId: goal?.milestones[0]?.id }, theirs?.id ?? ''),
      await editDay(other, first, { title: 'Mine now' }),
      await skip(other, second),
      await editFrom(other, second, { title: 'Mine now' }),
      await add(other, { ...weekly, goalId: goal?.id }),
    ];

    expect(responses.map((response) => response.status)).toEqual(Array(7).fill(404));
    expect(summary(await blocksOf(guest))).toEqual(before);
    expect(summary(await blocksOf(other))).toEqual(['2026-12-22 540 Theirs']);
  });

  it.each([
    ['a start without a length', { startMinute: 60 }],
    ['a block past midnight', { startMinute: 1410, durationMin: 60 }],
    ['an unknown field', { userId: 'someone' }],
  ])('rejects %s', async (_name, body) => {
    const response = await call(patchBlock, {
      cookie: other.cookie,
      method: 'PATCH',
      body,
      params: { blockId: 'any' },
    });

    expect(response.status).toBe(400);
  });
});

describe('horizon', () => {
  it('combines important blocks, due dates and target dates of the signed-in user', async () => {
    const guest = await newGuest();
    const soon: CreateBlock = { ...weekly, repeat: 'none', date: '2030-01-02' };
    await add(guest, { ...soon, title: 'Demo day', isImportant: true });
    await add(guest, { ...soon, title: 'Ordinary' });
    await add(other, { ...soon, title: 'Someone else’s', isImportant: true });

    const response = await read(getHorizon, guest, '/horizon?today=2026-12-22');
    const horizon = horizonSchema.parse(await response.json());
    const later = horizon.later.map((item) => `${item.type} ${item.title}`);

    expect(later).toContain('block Demo day');
    expect(later).toContain('goal Run a 10K');
    expect(later).toContain('milestone Put it online');
    expect(later).not.toContain('block Ordinary');
    expect(later).not.toContain('block Someone else’s');
    expect(later).not.toContain('milestone Sketch the main screens');
  });

  it('needs a signed-in user and a date', async () => {
    const anonymous = await call(getHorizon, {});
    const undated = await read(getHorizon, other, '/horizon');

    expect([anonymous.status, undated.status]).toEqual([401, 400]);
  });
});
