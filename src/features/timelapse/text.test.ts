import { describe, expect, it } from 'vitest';
import type { Session } from '@/contracts/sessions';
import { formatClip } from './format';
import { defaultTag, extrasOf, momentsOf } from './text';

const at = (time: string) => `2026-12-24T${time}.000Z`;

/** Twenty minutes of work with a ten-minute pause in the middle. */
const session: Session = {
  id: 'session',
  status: 'COMPLETED',
  title: 'Write the report',
  startedAt: at('21:50:00'),
  endedAt: at('22:20:00'),
  plannedMinutes: null,
  timerMode: 'STOPWATCH',
  pomodoro: null,
  timeZone: 'Europe/Paris',
  reflection: null,
  timeBlockId: null,
  goalId: null,
  milestoneId: null,
  goalTitle: null,
  goalColor: null,
  milestoneTitle: null,
  tag: null,
  segments: [
    { startedAt: at('21:50:00'), endedAt: at('22:00:00') },
    { startedAt: at('22:10:00'), endedAt: at('22:20:00') },
  ],
};
const clip = { fps: 30, durationMs: 100 };

describe('what the clocks said at each frame', () => {
  it('leaves pauses out of the focused time and uses the session’s time zone', () => {
    const times = [at('21:55:05'), at('22:05:00'), at('22:15:00')].map(Date.parse);

    expect(momentsOf(session, { ...clip, times })).toEqual([
      { focusedMs: 305_000, second: 22 * 3600 + 55 * 60 + 5 },
      { focusedMs: 600_000, second: 23 * 3600 + 5 * 60 },
      { focusedMs: 900_000, second: 23 * 3600 + 15 * 60 },
    ]);
  });

  it('spreads frames over the session when their times were not kept', () => {
    expect(momentsOf(session, clip).map((moment) => moment.focusedMs)).toEqual([
      0, 600_000, 600_000,
    ]);
  });
});

describe('the words on a sticker', () => {
  it('come from the session, with the tag that was typed', () => {
    const { words, totalMs } = extrasOf(session, [], 'Building', '12');
    expect(words).toMatchObject({ tag: 'Building', duration: '20m' });
    expect(words.date).toMatch(/24 Dec · 10:50 PM$/);
    expect(totalMs).toBe(1_200_000);
  });

  it('tag the kind of work, else the goal, else the title, cut to fit', () => {
    expect(defaultTag({ ...session, tag: 'Business', goalTitle: 'Ship the app' })).toBe('Business');
    expect(defaultTag(session)).toBe('Write the report');
    expect(defaultTag({ ...session, goalTitle: 'Ship the app' })).toBe('Ship the app');
    expect(defaultTag({ ...session, title: 'x'.repeat(100) })).toHaveLength(24);
  });
});

it('writes clip lengths, with tenths for short ones', () => {
  expect([400, 6400, 9990, 12_000, 72_500].map(formatClip)).toEqual([
    '0:00.4',
    '0:06.4',
    '0:10',
    '0:12',
    '1:12',
  ]);
});
