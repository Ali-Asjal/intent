import type { Page, Route } from '@playwright/test';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Session, StartSession } from '../../src/contracts/sessions';
import {
  endTime,
  startSession,
  transition,
  type SessionAction,
  type SessionState,
} from '../../src/domain/sessions/session';

const iso = (time: number) => new Date(time).toISOString();

/**
 * Answers for the server about sessions, by a clock that can be moved on, so that a round of
 * twenty-five minutes doesn't take that long. It follows the server's own rules. The page's clock
 * moves with it.
 */
export async function takeSessionClock(page: Page) {
  // The page's own, so that a request can't fall between moving the one and the other.
  // Between two pages there is none to read, and nothing has been moved on yet.
  const clock = () => page.evaluate(() => Date.now()).catch(() => Date.now());
  let queue: Promise<unknown> = Promise.resolve();
  /** One at a time, so that time never jumps between a reply being given and taken in. */
  function alone<Result>(task: () => Promise<Result>): Promise<Result> {
    const turn = queue.then(task);
    queue = turn.catch(() => null);
    return turn;
  }
  let state: SessionState | null = null;
  let about: Partial<Session> = {};
  const asked: string[] = [];
  await page.clock.install({ time: Date.now() });

  const session = () =>
    state && {
      title: 'Focus session',
      timeZone: null,
      reflection: null,
      timeBlockId: null,
      goalId: null,
      milestoneId: null,
      goalTitle: null,
      goalColor: null,
      milestoneTitle: null,
      tag: null,
      ...about,
      status: state.status,
      startedAt: iso(state.startedAt),
      endedAt: state.endedAt === null ? null : iso(state.endedAt),
      segments: state.segments.map(({ startedAt, endedAt }) => ({
        startedAt: iso(startedAt),
        endedAt: endedAt === null ? null : iso(endedAt),
      })),
    };

  const answer = async (route: Route) => {
    const request = route.request();
    const now = await clock();
    const action = new URL(request.url()).pathname.split('/')[5] as SessionAction | undefined;
    if (request.method() === 'GET') {
      const one = session();
      await route.fulfill({ json: { sessions: one ? [one] : [], now: iso(now) } });
      return;
    }
    const body = (request.postDataJSON() ?? {}) as StartSession & { endedAt?: string };
    if (action && state) {
      const at = body.endedAt ? endTime(state.segments, Date.parse(body.endedAt), now) : now;
      const next = at === null ? null : transition(state, action, at);
      if (!next) {
        await route.fulfill({ status: 409, json: { error: 'Refused.' } });
        return;
      }
      asked.push(action);
      state = next;
    } else if (request.method() === 'POST') {
      state = startSession(now);
      about = {
        id: body.id,
        title: body.title || 'Focus session',
        plannedMinutes: body.plannedMinutes ?? null,
        timerMode: body.timerMode ?? 'STOPWATCH',
        pomodoro: body.pomodoro ?? null,
      };
    }
    await route.fulfill({ json: { session: session() } });
  };
  await page.route('**/api/v1/sessions**', (route) =>
    alone(async () => {
      await answer(route);
      await sleep(30);
    }),
  );

  return {
    /** What the page has asked to be done to the session, in order. */
    asked,
    /** Lets this much time go by, all at once as a sleeping computer would with `asleep`. */
    async pass(minutes: number, { asleep = false } = {}) {
      if (asleep) {
        await alone(() => page.clock.fastForward(minutes * 60_000));
        return;
      }
      for (let left = minutes * 60; left > 0; left -= 30) {
        const step = Math.min(left, 30) * 1000;
        await alone(() => page.clock.fastForward(step));
        // For the page to ask for what fell due.
        await page.waitForTimeout(40);
      }
      // A moment more, for what falls due on the minute.
      await page.clock.runFor(1000);
    },
  };
}
