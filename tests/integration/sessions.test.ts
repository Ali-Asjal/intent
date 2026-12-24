import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { POST as postBlock, GET as getBlocks } from '@/app/api/v1/blocks/route';
import { DELETE as deleteGoal } from '@/app/api/v1/goals/[goalId]/route';
import { GET as getGoals } from '@/app/api/v1/goals/route';
import { PATCH as patchSeries } from '@/app/api/v1/series/[seriesId]/route';
import { POST as complete } from '@/app/api/v1/sessions/[sessionId]/complete/route';
import { POST as discard } from '@/app/api/v1/sessions/[sessionId]/discard/route';
import { POST as pause } from '@/app/api/v1/sessions/[sessionId]/pause/route';
import { POST as recover } from '@/app/api/v1/sessions/[sessionId]/recover/route';
import { POST as resume } from '@/app/api/v1/sessions/[sessionId]/resume/route';
import {
  DELETE as deleteSession,
  PATCH as patchSession,
} from '@/app/api/v1/sessions/[sessionId]/route';
import { GET as getSessions, POST as postSession } from '@/app/api/v1/sessions/route';
import { blockListSchema, type CreateBlock } from '@/contracts/blocks';
import { goalListSchema } from '@/contracts/goals';
import { sessionListSchema, sessionResponseSchema, type StartSession } from '@/contracts/sessions';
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

const start = ({ cookie }: Guest, body: Partial<StartSession> = {}) =>
  call(postSession, { cookie, method: 'POST', body: { id: crypto.randomUUID(), ...body } });

async function started(guest: Guest, body: Partial<StartSession> = {}) {
  const response = await start(guest, body);
  expect(response.status).toBe(201);
  return sessionResponseSchema.parse(await response.json()).session;
}

const act = (handler: typeof pause, { cookie }: Guest, sessionId: string, body?: unknown) =>
  call(handler, { cookie, method: 'POST', body, params: { sessionId } });

async function sessionsOf(guest: Guest, query = '') {
  const response = await read(getSessions, guest, `/sessions${query}`);
  return sessionListSchema.parse(await response.json()).sessions;
}

async function goalsOf(guest: Guest) {
  const response = await read(getGoals, guest, '/goals');
  return goalListSchema.parse(await response.json()).goals;
}

async function blocksOf(guest: Guest) {
  const response = await read(getBlocks, guest, '/blocks?from=2026-12-21&to=2027-01-17');
  return blockListSchema.parse(await response.json()).blocks;
}

async function addBlock({ cookie }: Guest, block: CreateBlock) {
  const response = await call(postBlock, { cookie, method: 'POST', body: block });
  expect(response.status).toBe(204);
}

describe('a session', () => {
  it('starts, pauses, resumes and completes with a note', async () => {
    const guest = await newGuest();
    const session = await started(guest, { title: 'Write' });
    expect(session).toMatchObject({ title: 'Write', status: 'ACTIVE', endedAt: null });

    expect((await act(pause, guest, session.id)).status).toBe(200);
    expect((await act(resume, guest, session.id)).status).toBe(200);
    const done = await act(complete, guest, session.id, { reflection: 'Went well' });
    const finished = sessionResponseSchema.parse(await done.json()).session;

    expect(finished).toMatchObject({ status: 'COMPLETED', reflection: 'Went well' });
    expect(finished.segments).toHaveLength(2);
    expect(finished.segments.every((segment) => segment.endedAt !== null)).toBe(true);
    expect(await sessionsOf(guest)).toEqual([finished]);
  });

  it('does nothing new when a request is sent again', async () => {
    const guest = await newGuest();
    const id = crypto.randomUUID();
    await started(guest, { id });
    expect((await start(guest, { id })).status).toBe(200);

    await act(pause, guest, id);
    await act(pause, guest, id);
    await act(resume, guest, id);
    await act(resume, guest, id);
    await act(complete, guest, id, {});
    await act(complete, guest, id, {});

    const sessions = await sessionsOf(guest);
    expect(sessions).toHaveLength(1);
    expect(sessions[0]?.segments).toHaveLength(2);
    expect((await act(resume, guest, id)).status).toBe(409);
  });

  it('can end at an earlier time, but not before its last work began', async () => {
    const guest = await newGuest();
    const session = await started(guest);
    const begun = new Date(Date.now() - 60 * 60_000);
    // As if it had been left running for an hour.
    await db().focusSession.update({ where: { id: session.id }, data: { startedAt: begun } });
    await db().sessionSegment.updateMany({
      where: { focusSessionId: session.id },
      data: { startedAt: begun },
    });

    const tooEarly = new Date(begun.getTime() - 1000).toISOString();
    expect((await act(complete, guest, session.id, { endedAt: tooEarly })).status).toBe(400);
    expect((await act(complete, guest, session.id, { endedAt: 'noon' })).status).toBe(400);

    const endedAt = new Date(begun.getTime() + 20 * 60_000).toISOString();
    const response = await act(complete, guest, session.id, { endedAt });
    const finished = sessionResponseSchema.parse(await response.json()).session;
    expect(finished).toMatchObject({ status: 'COMPLETED', endedAt });
    expect(finished.segments).toEqual([{ startedAt: begun.toISOString(), endedAt }]);
  });

  it('can be recovered at the time its recording stopped, only by its owner', async () => {
    const guest = await newGuest();
    const session = await started(guest);
    const endedAt = session.startedAt;

    expect((await act(recover, other, session.id, { endedAt })).status).toBe(404);
    const response = await act(recover, guest, session.id, { endedAt });
    const recovered = sessionResponseSchema.parse(await response.json()).session;

    expect(recovered).toMatchObject({ status: 'RECOVERED', endedAt });
    expect((await act(recover, guest, session.id, { endedAt })).status).toBe(200);
    expect(await sessionsOf(guest)).toEqual([recovered]);
  });

  it('notes that frames are being saved, only for its owner', async () => {
    const guest = await newGuest();
    const { id } = await started(guest);
    const note = (cookie: string, captureMode: string) =>
      call(patchSession, {
        cookie,
        method: 'PATCH',
        body: { captureMode },
        params: { sessionId: id },
      });
    const saved = () => db().focusSession.findUniqueOrThrow({ where: { id } });

    expect((await note(other.cookie, 'FRAMES')).status).toBe(404);
    expect((await note(guest.cookie, 'NONE')).status).toBe(400);
    expect(await saved()).toMatchObject({ captureMode: 'NONE' });
    expect((await note(guest.cookie, 'FRAMES')).status).toBe(200);
    expect(await saved()).toMatchObject({ captureMode: 'FRAMES' });
  });

  it('never ends in the future', async () => {
    const guest = await newGuest();
    const session = await started(guest);
    const endedAt = new Date(Date.now() + 60 * 60_000).toISOString();
    const response = await act(complete, guest, session.id, { endedAt });
    const finished = sessionResponseSchema.parse(await response.json()).session;
    expect(Date.parse(finished.endedAt ?? '')).toBeLessThanOrEqual(Date.now());
  });

  it('remembers the time zone, and starts without one it does not know', async () => {
    const guest = await newGuest();
    const session = await started(guest, { timeZone: 'Europe/London' });
    expect(session.timeZone).toBe('Europe/London');
    await act(complete, guest, session.id, {});
    expect((await started(guest, { timeZone: 'Mars/Base' })).timeZone).toBeNull();
  });

  it('allows only one running or paused session at a time', async () => {
    const guest = await newGuest();
    const responses = await Promise.all([start(guest), start(guest)]);
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);

    const [running] = await sessionsOf(guest);
    await act(pause, guest, running?.id ?? '');
    expect((await start(guest)).status).toBe(409);
  });

  it('leaves a discarded session out of the list', async () => {
    const guest = await newGuest();
    const session = await started(guest);
    expect((await act(discard, guest, session.id)).status).toBe(200);
    expect(await sessionsOf(guest)).toEqual([]);
    expect((await start(guest)).status).toBe(201);
  });

  it('lists what is running or ended since a moment', async () => {
    const guest = await newGuest();
    const old = await started(guest);
    await act(complete, guest, old.id, {});
    const running = await started(guest);
    const later = new Date(Date.now() + 60_000).toISOString();

    expect((await sessionsOf(guest, `?since=${later}`)).map((one) => one.id)).toEqual([running.id]);
  });

  it('refuses requests that are not valid', async () => {
    const guest = await newGuest();
    expect((await start(guest, { id: 'not-a-uuid' })).status).toBe(400);
    expect((await start(guest, { timeBlockId: 'a', goalId: 'b' })).status).toBe(400);
    expect((await call(postSession, { method: 'POST', body: {} })).status).toBe(401);
  });
});

describe('timers', () => {
  const rounds = { focusMinutes: 25, breakMinutes: 5, longBreakMinutes: 15, longBreakEvery: 4 };

  it('keeps how a session is timed, a stopwatch unless told otherwise', async () => {
    const guest = await newGuest();
    const plain = await started(guest);
    expect(plain).toMatchObject({ timerMode: 'STOPWATCH', pomodoro: null });
    await act(complete, guest, plain.id, {});

    const session = await started(guest, { timerMode: 'POMODORO', pomodoro: rounds });
    expect(session).toMatchObject({ timerMode: 'POMODORO', pomodoro: rounds });
    expect((await sessionsOf(guest))[0]).toEqual(session);
  });

  it('refuses rounds that are missing, out of range or not for a pomodoro', async () => {
    const guest = await newGuest();
    for (const body of [
      { timerMode: 'POMODORO' },
      { pomodoro: rounds },
      { timerMode: 'POMODORO', pomodoro: { ...rounds, focusMinutes: 0 } },
      { timerMode: 'COUNTDOWN' },
    ] as Partial<StartSession>[]) {
      expect((await start(guest, body)).status).toBe(400);
    }
    expect((await start(guest, { timerMode: 'COUNTDOWN', plannedMinutes: 20 })).status).toBe(201);
  });

  it('closes a round when it ended, however late that is sent', async () => {
    const guest = await newGuest();
    const session = await started(guest, { timerMode: 'POMODORO', pomodoro: rounds });
    // As if the computer had slept through the end of the round.
    const begun = new Date(Date.now() - 60 * 60_000);
    await db().focusSession.update({ where: { id: session.id }, data: { startedAt: begun } });
    await db().sessionSegment.updateMany({
      where: { focusSessionId: session.id },
      data: { startedAt: begun },
    });

    const tooEarly = new Date(begun.getTime() - 1000).toISOString();
    expect((await act(pause, guest, session.id, { endedAt: tooEarly })).status).toBe(400);
    const endedAt = new Date(begun.getTime() + 25 * 60_000).toISOString();
    const paused = await act(pause, guest, session.id, { endedAt });
    const resting = sessionResponseSchema.parse(await paused.json()).session;
    expect(resting).toMatchObject({ status: 'PAUSED', segments: [{ endedAt }] });

    // Another tab saying the same, or late for the round before, does no harm.
    expect((await act(pause, guest, session.id, { endedAt })).status).toBe(200);
    await act(resume, guest, session.id);
    expect((await act(pause, guest, session.id, { endedAt })).status).toBe(400);
    expect((await sessionsOf(guest))[0]?.status).toBe('ACTIVE');
  });
});

describe('links', () => {
  it('takes its title from the goal, and keeps its history when the goal goes', async () => {
    const guest = await newGuest();
    const [goal] = await goalsOf(guest);
    const session = await started(guest, { goalId: goal?.id });
    expect(session).toMatchObject({ title: goal?.title, goalId: goal?.id });
    await act(complete, guest, session.id, {});

    await call(deleteGoal, {
      cookie: guest.cookie,
      method: 'DELETE',
      params: { goalId: goal?.id ?? '' },
    });

    // The kind of work it was outlives the goal too.
    expect(goal?.tag).toBe('Business');
    expect(await sessionsOf(guest)).toMatchObject([
      { id: session.id, goalId: null, tag: 'Business' },
    ]);
  });

  it('has the tag of its goal, and its own only without one', async () => {
    const guest = await newGuest();
    const [goal] = await goalsOf(guest);
    const own = await started(guest, { tag: ' academics ' });
    expect(own.tag).toBe('Academics');
    await act(complete, guest, own.id, {});
    const tied = await started(guest, { goalId: goal?.id, tag: 'Personal' });
    expect(tied.tag).toBe('Business');
    await act(discard, guest, tied.id);

    const edit = async (body: unknown) => {
      await call(patchSession, {
        cookie: guest.cookie,
        method: 'PATCH',
        params: { sessionId: own.id },
        body,
      });
      return (await sessionsOf(guest))[0]?.tag;
    };
    expect(await edit({ tag: 'Side project' })).toBe('Side project');
    expect(await edit({ goalId: goal?.id })).toBe('Business');
    expect(await edit({ goalId: null })).toBe('Side project');
    expect(await edit({ tag: null })).toBeNull();
  });

  it('can be planned for less than its block, when it starts late', async () => {
    const guest = await newGuest();
    await addBlock(guest, {
      title: 'Write',
      date: '2026-12-22',
      startMinute: 540,
      durationMin: 60,
    });
    const timeBlockId = (await blocksOf(guest))[0]?.id;
    const late = await started(guest, { timeBlockId, plannedMinutes: 20 });
    expect(late.plannedMinutes).toBe(20);
    await act(discard, guest, late.id);
    expect((await started(guest, { timeBlockId })).plannedMinutes).toBe(60);
  });

  it('saves one day of a repeat as a block, and keeps the link when the series changes', async () => {
    const guest = await newGuest();
    await addBlock(guest, {
      title: 'Practise',
      date: '2026-12-22',
      startMinute: 540,
      durationMin: 60,
      repeat: 'daily',
    });
    const day = (await blocksOf(guest)).find((block) => block.date === '2026-12-23');
    const seriesId = day?.seriesId ?? '';

    const session = await started(guest, { occurrence: { seriesId, date: '2026-12-23' } });
    expect(session).toMatchObject({ title: 'Practise', plannedMinutes: 60 });
    expect(session.timeBlockId).not.toBeNull();
    expect(session.timeBlockId).not.toBe(seriesId);
    await act(complete, guest, session.id, {});

    const saved = (await blocksOf(guest)).filter((block) => block.date === '2026-12-23');
    expect(saved.map((block) => block.id)).toEqual([session.timeBlockId]);

    // Without the link check, this would delete the day and clear the session's block.
    await call(patchSeries, {
      cookie: guest.cookie,
      method: 'PATCH',
      body: { from: '2026-12-23', title: 'Rehearse' },
      params: { seriesId },
    });
    expect(await sessionsOf(guest)).toMatchObject([{ timeBlockId: session.timeBlockId }]);
  });
});

describe('a repeat with a day already worked', () => {
  async function workedSeries() {
    const guest = await newGuest();
    await addBlock(guest, {
      title: 'Practise',
      date: '2026-12-22',
      startMinute: 540,
      durationMin: 60,
      repeat: 'weekly',
    });
    const seriesId = (await blocksOf(guest))[0]?.seriesId ?? '';
    const session = await started(guest, { occurrence: { seriesId, date: '2026-12-22' } });
    await act(complete, guest, session.id, {});
    const change = (body: object) =>
      call(patchSeries, { cookie: guest.cookie, method: 'PATCH', body, params: { seriesId } });
    return { guest, change };
  }

  const summary = async (guest: Guest) =>
    (await blocksOf(guest)).map(
      (block) => `${block.date} ${String(block.startMinute)} ${block.title}`,
    );

  it('keeps when that day was planned, but takes a new title', async () => {
    const { guest, change } = await workedSeries();
    await change({
      from: '2026-12-29',
      all: true,
      title: 'Rehearse',
      startMinute: 840,
      durationMin: 30,
    });
    expect((await summary(guest)).sort()).toEqual([
      '2026-12-22 540 Rehearse',
      '2026-12-29 840 Rehearse',
      '2027-01-05 840 Rehearse',
      '2027-01-12 840 Rehearse',
    ]);
  });

  it('does not move that day, or plan it twice', async () => {
    const { guest, change } = await workedSeries();
    await change({ from: '2026-12-29', all: true, date: '2026-12-30' });
    expect((await summary(guest)).sort()).toEqual([
      '2026-12-22 540 Practise',
      '2026-12-30 540 Practise',
      '2027-01-06 540 Practise',
      '2027-01-13 540 Practise',
    ]);
  });
});

describe('managing history', () => {
  const edit = ({ cookie }: Guest, sessionId: string, body: unknown) =>
    call(patchSession, { cookie, method: 'PATCH', body, params: { sessionId } });
  const remove = ({ cookie }: Guest, sessionId: string) =>
    call(deleteSession, { cookie, method: 'DELETE', params: { sessionId } });

  it('renames a session, moves it to a goal and deletes it', async () => {
    const guest = await newGuest();
    const [goal] = await goalsOf(guest);
    const session = await started(guest, { plannedMinutes: 25 });
    expect(session.plannedMinutes).toBe(25);
    expect((await remove(guest, session.id)).status).toBe(409);
    await act(complete, guest, session.id, {});

    expect((await edit(guest, session.id, { title: 'New', goalId: goal?.id })).status).toBe(200);
    expect((await edit(guest, session.id, {})).status).toBe(400);
    expect((await edit(guest, session.id, { title: ' ' })).status).toBe(400);
    expect(await sessionsOf(guest)).toMatchObject([{ title: 'New', goalId: goal?.id }]);

    expect((await remove(guest, session.id)).status).toBe(204);
    expect(await sessionsOf(guest)).toEqual([]);
  });

  it('can be put on a block afterwards, taking its goal', async () => {
    const guest = await newGuest();
    const [goal] = await goalsOf(guest);
    await addBlock(guest, {
      title: 'Practise',
      date: '2026-12-22',
      startMinute: 540,
      durationMin: 60,
      repeat: 'daily',
      goalId: goal?.id,
    });
    const day = (await blocksOf(guest)).find((block) => block.date === '2026-12-23');
    const occurrence = { seriesId: day?.seriesId ?? '', date: '2026-12-23' };
    const session = await started(guest);
    await act(complete, guest, session.id, {});

    expect((await edit(guest, session.id, { occurrence })).status).toBe(200);
    const saved = (await blocksOf(guest)).find((block) => block.date === '2026-12-23');
    expect(await sessionsOf(guest)).toMatchObject([{ timeBlockId: saved?.id, goalId: goal?.id }]);

    expect((await edit(guest, session.id, { timeBlockId: null })).status).toBe(200);
    expect(await sessionsOf(guest)).toMatchObject([{ timeBlockId: null, goalId: goal?.id }]);

    const stranger = await newGuest();
    const theirs = await started(stranger);
    expect((await edit(stranger, theirs.id, { timeBlockId: saved?.id })).status).toBe(404);
    expect((await edit(stranger, theirs.id, { occurrence })).status).toBe(404);
  });

  it('refuses another user’s session or goal', async () => {
    const guest = await newGuest();
    const session = await started(guest);
    await act(complete, guest, session.id, {});
    const [theirs] = await goalsOf(other);

    expect((await edit(guest, session.id, { goalId: theirs?.id })).status).toBe(404);
    expect((await edit(other, session.id, { title: 'Mine now' })).status).toBe(404);
    expect((await remove(other, session.id)).status).toBe(404);
    expect(await sessionsOf(guest)).toMatchObject([{ id: session.id, goalId: null }]);
  });
});

describe('another user', () => {
  it('cannot read, change or link to a session or what it is on', async () => {
    const guest = await newGuest();
    const [goal] = await goalsOf(guest);
    await addBlock(guest, {
      title: 'Mine',
      date: '2026-12-22',
      startMinute: null,
      durationMin: null,
    });
    await addBlock(guest, {
      title: 'Daily',
      date: '2026-12-22',
      startMinute: null,
      durationMin: null,
      repeat: 'daily',
    });
    const blocks = await blocksOf(guest);
    const oneOff = blocks.find((block) => block.title === 'Mine');
    const repeat = blocks.find((block) => block.title === 'Daily');
    const session = await started(guest);

    expect((await start(other, { goalId: goal?.id })).status).toBe(404);
    expect((await start(other, { milestoneId: goal?.milestones[0]?.id })).status).toBe(404);
    expect((await start(other, { timeBlockId: oneOff?.id })).status).toBe(404);
    const occurrence = { seriesId: repeat?.seriesId ?? '', date: '2026-12-22' };
    expect((await start(other, { occurrence })).status).toBe(404);
    // Someone else's ID is neither returned nor overwritten.
    expect((await start(other, { id: session.id })).status).toBe(404);

    expect(await sessionsOf(other)).toEqual([]);
    for (const handler of [pause, resume, discard]) {
      expect((await act(handler, other, session.id)).status).toBe(404);
    }
    expect((await act(complete, other, session.id, {})).status).toBe(404);
    const note = await call(patchSession, {
      cookie: other.cookie,
      method: 'PATCH',
      body: { reflection: 'Not yours' },
      params: { sessionId: session.id },
    });
    expect(note.status).toBe(404);
    expect(await sessionsOf(guest)).toMatchObject([{ status: 'ACTIVE', reflection: null }]);
  });
});
