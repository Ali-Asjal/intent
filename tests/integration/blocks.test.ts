import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DELETE as removeBlock } from '@/app/api/v1/blocks/[blockId]/route';
import { GET as getBlocks, POST as postBlock } from '@/app/api/v1/blocks/route';
import { GET as getGoals } from '@/app/api/v1/goals/route';
import { DELETE as removeMilestone } from '@/app/api/v1/milestones/[milestoneId]/route';
import { DELETE as removeSeries } from '@/app/api/v1/series/[seriesId]/route';
import { blockListSchema, type CreateBlock } from '@/contracts/blocks';
import { goalListSchema } from '@/contracts/goals';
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

const milestoneOf = async ({ cookie }: Guest) => {
  const { goals } = goalListSchema.parse(await (await call(getGoals, { cookie })).json());
  const milestone = goals[0]?.milestones[1];
  if (!milestone) throw new Error('The sample data has changed');
  return milestone;
};

async function blocksOf({ cookie }: Guest, from: string, to: string) {
  const request = (url: Request) => getBlocks(url, { params: Promise.resolve({}) });
  const response = await request(
    new Request(`http://localhost:3000/api/v1/blocks?from=${from}&to=${to}`, {
      headers: { cookie },
    }),
  );
  return blockListSchema.parse(await response.json()).blocks;
}

const add = ({ cookie }: Guest, body: CreateBlock) =>
  call(postBlock, { cookie, method: 'POST', body });

// 22 December 2026 is a Tuesday.
const block: CreateBlock = {
  title: 'Practise',
  date: '2026-12-22',
  startMinute: 1320,
  durationMin: 60,
};

describe('calendar blocks', () => {
  it('works out the days of a repeating block and marks its milestone', async () => {
    const milestone = await milestoneOf(owner);

    const response = await add(owner, { ...block, repeat: 'weekly', milestoneId: milestone.id });

    expect(response.status).toBe(204);
    const found = await blocksOf(owner, '2026-12-21', '2027-01-10');
    expect(found.map((item) => item.date)).toEqual(['2026-12-22', '2026-12-29', '2027-01-05']);
    expect(found[0]).toMatchObject({ occurrenceDate: '2026-12-22', goalColor: 'indigo' });
    expect((await milestoneOf(owner)).scheduled).toBe(true);
  });

  it('keeps blocks private and refuses another user’s changes', async () => {
    await add(owner, { ...block, title: 'Once', date: '2027-03-01' });
    await add(owner, { ...block, title: 'Always', date: '2027-03-02', repeat: 'daily' });
    const mine = await blocksOf(owner, '2027-03-01', '2027-03-02');
    const once = mine.find((item) => item.title === 'Once')?.id ?? '';
    const series = mine.find((item) => item.title === 'Always')?.id ?? '';
    const milestone = await milestoneOf(owner);
    const { cookie } = other;

    const responses = [
      await add(other, { ...block, milestoneId: milestone.id }),
      await call(removeBlock, { cookie, method: 'DELETE', params: { blockId: once } }),
      await call(removeSeries, { cookie, method: 'DELETE', params: { seriesId: series } }),
    ];

    expect(responses.map((response) => response.status)).toEqual([404, 404, 404]);
    expect(await blocksOf(other, '2027-03-01', '2027-03-02')).toEqual([]);
    expect(await blocksOf(owner, '2027-03-01', '2027-03-02')).toEqual(mine);
  });

  it('keeps a block when its milestone is deleted', async () => {
    const milestone = await milestoneOf(other);
    await add(other, { ...block, date: '2027-04-01', milestoneId: milestone.id });

    await call(removeMilestone, {
      cookie: other.cookie,
      method: 'DELETE',
      params: { milestoneId: milestone.id },
    });

    expect(await blocksOf(other, '2027-04-01', '2027-04-01')).toHaveLength(1);
  });

  it.each([
    ['a start time without a length', { ...block, durationMin: null }],
    ['an unknown repeat', { ...block, repeat: 'yearly' }],
    ['a time past midnight', { ...block, startMinute: 1440 }],
  ])('rejects %s', async (_name, body) => {
    const response = await call(postBlock, { cookie: owner.cookie, method: 'POST', body });

    expect(response.status).toBe(400);
  });
});
