import { describe, expect, it } from 'vitest';
import {
  endTime,
  isFinished,
  isLive,
  sessionActions,
  startSession,
  transition,
  type SessionAction,
  type SessionState,
} from './session';

const minute = 60_000;

/** Runs actions at the given minutes, failing the test if one is refused. */
function run(...steps: [SessionAction, number][]): SessionState {
  return steps.reduce((session, [action, at]) => {
    const next = transition(session, action, at * minute);
    if (!next) throw new Error(`${action} was refused while ${session.status}`);
    return next;
  }, startSession(0));
}

describe('a focus session', () => {
  it('starts active, with one running segment', () => {
    expect(startSession(5)).toEqual({
      status: 'ACTIVE',
      startedAt: 5,
      endedAt: null,
      segments: [{ startedAt: 5, endedAt: null }],
    });
  });

  it('closes the segment on pause and opens another on resume', () => {
    expect(run(['pause', 10], ['resume', 15])).toMatchObject({
      status: 'ACTIVE',
      endedAt: null,
      segments: [
        { startedAt: 0, endedAt: 10 * minute },
        { startedAt: 15 * minute, endedAt: null },
      ],
    });
  });

  it.each([
    ['complete', 'COMPLETED'],
    ['recover', 'RECOVERED'],
    ['discard', 'DISCARDED'],
  ] as const)('can %s while active', (action, status) => {
    expect(run([action, 20])).toMatchObject({
      status,
      endedAt: 20 * minute,
      segments: [{ startedAt: 0, endedAt: 20 * minute }],
    });
  });

  it.each(['complete', 'recover', 'discard'] as const)(
    'keeps the pause out of the segments when %s ends a paused session',
    (action) => {
      expect(run(['pause', 10], [action, 60])).toMatchObject({
        endedAt: 60 * minute,
        segments: [{ startedAt: 0, endedAt: 10 * minute }],
      });
    },
  );

  it.each(sessionActions)('is unchanged when %s is repeated', (action) => {
    const once = action === 'resume' ? run(['pause', 1], ['resume', 2]) : run([action, 1]);
    expect(transition(once, action, 9 * minute)).toBe(once);
  });

  it.each(['complete', 'recover', 'discard'] as const)('accepts nothing else after %s', (end) => {
    const session = run([end, 10]);
    for (const action of sessionActions.filter((other) => other !== end)) {
      expect(transition(session, action, 20 * minute)).toBeNull();
    }
  });

  it('never ends a segment before it started', () => {
    expect(run(['pause', -5]).segments).toEqual([{ startedAt: 0, endedAt: 0 }]);
  });

  it('can be ended earlier, but not before the last work began or in the future', () => {
    const { segments } = run(['pause', 10], ['resume', 20]);
    expect(endTime(segments, 25 * minute, 60 * minute)).toBe(25 * minute);
    expect(endTime(segments, 19 * minute, 60 * minute)).toBeNull();
    // A browser's clock can be slightly ahead of the server's.
    expect(endTime(segments, 61 * minute, 60 * minute)).toBe(60 * minute);

    const paused = run(['pause', 10]).segments;
    expect(endTime(paused, 9 * minute, 60 * minute)).toBeNull();
    expect(endTime(paused, 10 * minute, 60 * minute)).toBe(10 * minute);
  });

  it('knows which statuses are running and which count', () => {
    expect((['ACTIVE', 'PAUSED', 'COMPLETED'] as const).map(isLive)).toEqual([true, true, false]);
    expect((['COMPLETED', 'RECOVERED', 'DISCARDED'] as const).map(isFinished)).toEqual([
      true,
      true,
      false,
    ]);
  });
});
