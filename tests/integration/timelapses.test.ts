import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GET as exportAccount } from '@/app/api/v1/account/route';
import { POST as complete } from '@/app/api/v1/sessions/[sessionId]/complete/route';
import { DELETE as deleteSession } from '@/app/api/v1/sessions/[sessionId]/route';
import { POST as postSession } from '@/app/api/v1/sessions/route';
import { DELETE as remove } from '@/app/api/v1/timelapses/[timelapseId]/route';
import { GET as list, POST as post } from '@/app/api/v1/timelapses/route';
import { accountExportSchema } from '@/contracts/account';
import { timelapseListSchema, type CreateTimelapse } from '@/contracts/timelapses';
import { db } from '@/server/db/client';
import { call, createGuest, deleteUsers } from './helpers';

type Guest = Awaited<ReturnType<typeof createGuest>>;
const guests: Guest[] = [];
let other: Guest;

async function newGuest() {
  const guest = await createGuest();
  guests.push(guest);
  return guest;
}

beforeAll(async () => {
  other = await newGuest();
});

afterAll(async () => {
  await deleteUsers(guests.map((guest) => guest.id));
  await db().$disconnect();
});

async function session({ cookie }: Guest, finished = true) {
  const id = crypto.randomUUID();
  await call(postSession, { cookie, method: 'POST', body: { id } });
  if (finished) {
    await call(complete, { cookie, method: 'POST', body: {}, params: { sessionId: id } });
  }
  return id;
}

const videoOf = (focusSessionId: string): CreateTimelapse => ({
  id: crypto.randomUUID(),
  focusSessionId,
  deviceId: crypto.randomUUID(),
  aspectRatio: '16:9',
  width: 1920,
  height: 1080,
  fps: 30,
  durationMs: 4000,
  sizeBytes: 1_000_000,
  mimeType: 'video/mp4',
  renderer: 'webcodecs',
});

const add = ({ cookie }: Guest, body: unknown) => call(post, { cookie, method: 'POST', body });

async function videos({ cookie }: Guest) {
  const response = await call(list, { cookie });
  return timelapseListSchema.parse(await response.json()).timelapses;
}

const drop = ({ cookie }: Guest, timelapseId: string) =>
  call(remove, { cookie, method: 'DELETE', params: { timelapseId } });

describe('timelapse details', () => {
  it('are saved once, however often they are sent', async () => {
    const mine = await newGuest();
    const video = videoOf(await session(mine));

    expect((await add(mine, video)).status).toBe(201);
    expect((await add(mine, video)).status).toBe(200);
    expect(await videos(mine)).toEqual([expect.objectContaining(video)]);
  });

  it('need a finished session and nothing extra', async () => {
    const mine = await newGuest();
    const running = await session(mine, false);

    expect((await add(mine, videoOf(running))).status).toBe(400);
    expect((await add(mine, { ...videoOf(running), video: 'footage' })).status).toBe(400);
    expect((await call(post, { method: 'POST', body: videoOf(running) })).status).toBe(401);
  });

  it('are kept from everyone else', async () => {
    const mine = await newGuest();
    const video = videoOf(await session(mine));
    await add(mine, video);

    // Another user can't attach to my session, read, take over or delete my video.
    expect((await add(other, videoOf(video.focusSessionId))).status).toBe(404);
    expect((await add(other, { ...video, focusSessionId: await session(other) })).status).toBe(404);
    expect(await videos(other)).toEqual([]);
    expect((await drop(other, video.id)).status).toBe(404);
    const exported: unknown = await (await call(exportAccount, { cookie: other.cookie })).json();
    expect(accountExportSchema.parse(exported).timelapses).toEqual([]);
    expect(await videos(mine)).toHaveLength(1);

    expect((await drop(mine, video.id)).status).toBe(204);
    expect(await videos(mine)).toEqual([]);
  });

  it('go when their session is deleted', async () => {
    const mine = await newGuest();
    const video = videoOf(await session(mine));
    await add(mine, video);

    await call(deleteSession, {
      cookie: mine.cookie,
      method: 'DELETE',
      params: { sessionId: video.focusSessionId },
    });
    expect(await db().timelapse.count({ where: { userId: mine.id } })).toBe(0);
  });
});
