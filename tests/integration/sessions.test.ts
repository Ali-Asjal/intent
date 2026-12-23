import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { POST as postBlock, GET as getBlocks } from '@/app/api/v1/blocks/route';
import { DELETE as deleteGoal } from '@/app/api/v1/goals/[goalId]/route';
import { GET as getGoals } from '@/app/api/v1/goals/route';
import { PATCH as patchSeries } from '@/app/api/v1/series/[seriesId]/route';
import { POST as complete } from '@/app/api/v1/sessions/[sessionId]/complete/route';
import { POST as discard } from '@/app/api/v1/sessions/[sessionId]/discard/route';
import { POST as pause } from '@/app/api/v1/sessions/[sessionId]/pause/route';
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

    expect(await sessionsOf(guest)).toMatchObject([{ id: session.id, goalId: null }]);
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
