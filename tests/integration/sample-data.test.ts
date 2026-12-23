import { afterAll, describe, expect, it } from 'vitest';
import { GET as getBlocks } from '@/app/api/v1/blocks/route';
import { GET as getSessions } from '@/app/api/v1/sessions/route';
import { blockListSchema } from '@/contracts/blocks';
import { sessionListSchema } from '@/contracts/sessions';
import { addDays } from '@/domain/schedule/calendar';
import { recordedSpans } from '@/domain/sessions/recorded';
import { clockAt } from '@/domain/sessions/time-zone';
import { db } from '@/server/db/client';
import { call, createGuest, deleteUsers, origin } from './helpers';

const zone = 'Pacific/Auckland';
let guestId = '';

afterAll(async () => {
  await deleteUsers([guestId]);
  await db().$disconnect();
});

describe('a new guest’s calendar', () => {
  it('has work done, missed and still to come, on the days where they are', async () => {
    const { id, cookie } = await createGuest(zone);
    guestId = id;
    const { date: today } = clockAt(Date.now(), zone);
    const range = `from=${addDays(today, -13)}&to=${addDays(today, 7)}`;
    const reply = await getBlocks(
      new Request(`${origin}/api/v1/blocks?${range}`, { headers: { cookie } }),
      { params: Promise.resolve({}) },
    );
    const { blocks } = blockListSchema.parse(await reply.json());
    const { sessions } = sessionListSchema.parse(
      await (await call(getSessions, { cookie })).json(),
    );

    // At least the five working days of last week, less the one missed.
    expect(sessions.length).toBeGreaterThanOrEqual(4);
    for (const session of sessions) {
      const block = blocks.find((one) => one.id === session.timeBlockId);
      const segments = session.segments.map((segment) => ({
        startedAt: Date.parse(segment.startedAt),
        endedAt: Date.parse(segment.endedAt ?? ''),
      }));
      expect(recordedSpans(segments, 0, zone)[0]?.date).toBe(block?.date);
      expect(Date.parse(session.endedAt ?? '')).toBeLessThan(Date.now());
    }
    const past = blocks.filter((block) => block.kind === 'DEEP_WORK' && block.date < today);
    const workedBefore = past.filter((block) =>
      sessions.some((session) => session.timeBlockId === block.id),
    );
    expect(past.length - workedBefore.length).toBe(1);
    expect(blocks.some((block) => block.date > today)).toBe(true);
  });
});
