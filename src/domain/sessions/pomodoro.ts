import type { Segment } from './session';
import { activeMs } from './time';

/** Work split into rounds with breaks between them. Every fourth or so break is a longer one. */
export type Pomodoro = {
  focusMinutes: number;
  breakMinutes: number;
  longBreakMinutes: number;
  /** How many rounds come before each long break. */
  longBreakEvery: number;
};

export const defaultPomodoro: Pomodoro = {
  focusMinutes: 25,
  breakMinutes: 5,
  longBreakMinutes: 15,
  longBreakEvery: 4,
};

/** Rounds to start from. Each number can be changed afterwards. */
export const pomodoroPresets: readonly Pomodoro[] = [
  defaultPomodoro,
  { focusMinutes: 50, breakMinutes: 10, longBreakMinutes: 30, longBreakEvery: 4 },
  { focusMinutes: 90, breakMinutes: 20, longBreakMinutes: 30, longBreakEvery: 2 },
];

export const pomodoroLimits = {
  focusMinutes: { min: 5, max: 180 },
  breakMinutes: { min: 1, max: 60 },
  longBreakMinutes: { min: 1, max: 120 },
  longBreakEvery: { min: 2, max: 12 },
} as const satisfies Record<keyof Pomodoro, { min: number; max: number }>;

export const pomodoroFields = Object.keys(pomodoroLimits) as (keyof Pomodoro)[];

/** Rounds as the browser kept them. Anything unreadable or out of range is the usual number. */
export function readPomodoro(stored: string): Pomodoro {
  const parts = stored.split('/').map(Number);
  const read = { ...defaultPomodoro };
  pomodoroFields.forEach((field, index) => {
    const value = parts[index];
    const { min, max } = pomodoroLimits[field];
    if (value !== undefined && Number.isInteger(value) && value >= min && value <= max) {
      read[field] = value;
    }
  });
  return read;
}

export const writePomodoro = (pomodoro: Pomodoro) =>
  pomodoroFields.map((field) => pomodoro[field]).join('/');

const minute = 60_000;
/**
 * A round closed this near its length was a whole one. The server never ends one later than its own
 * clock, which can be a little behind if the computer's was put right meanwhile.
 */
const slack = 5000;

export type Phase =
  | {
      name: 'focus';
      /** 1 for the first. */
      round: number;
      leftMs: number;
      /** When it ends if nothing stops it, or `null` while it is paused. */
      endsAt: number | null;
    }
  | {
      name: 'break' | 'long-break';
      /** The round it follows. */
      round: number;
      /** Below zero once it is over. */
      leftMs: number;
      startedAt: number;
      endsAt: number;
    };

/**
 * Which part of a pomodoro session it is. Breaks are kept as pauses, so this is worked out from the
 * time worked: a pause at the end of a whole round is a break, and any other is just a pause.
 */
export function phaseOf(segments: readonly Segment[], pomodoro: Pomodoro, now: number): Phase {
  const focusMs = pomodoro.focusMinutes * minute;
  const last = segments.at(-1);
  const running = last?.endedAt === null;
  const worked = activeMs(running ? segments.slice(0, -1) : segments, now);
  const whole = Math.floor((worked + slack) / focusMs);

  const breakAfter = (round: number, startedAt: number): Phase => {
    const long = round % pomodoro.longBreakEvery === 0;
    const endsAt = startedAt + (long ? pomodoro.longBreakMinutes : pomodoro.breakMinutes) * minute;
    return {
      name: long ? 'long-break' : 'break',
      round,
      leftMs: endsAt - now,
      startedAt,
      endsAt,
    };
  };

  const round = whole + 1;
  const leftMs = round * focusMs - worked;
  if (running) {
    const endsAt = last.startedAt + leftMs;
    // The break has begun even if nothing has closed the round yet, as after the computer slept.
    if (now >= endsAt) return breakAfter(round, endsAt);
    return { name: 'focus', round, leftMs: endsAt - now, endsAt };
  }
  if (last?.endedAt != null && whole > 0 && worked - whole * focusMs <= slack) {
    return breakAfter(whole, last.endedAt);
  }
  return { name: 'focus', round, leftMs, endsAt: null };
}

/** How many whole rounds a session had. */
export const roundsDone = (segments: readonly Segment[], pomodoro: Pomodoro, now: number) =>
  Math.floor((activeMs(segments, now) + slack) / (pomodoro.focusMinutes * minute));

/** How late a break may be noticed to be over and still lead straight into the next round. */
const onTime = 90_000;

/**
 * What has to happen now for the session to follow its rounds: `pause` at the moment a round
 * ended, or `resume` after a break. A break noticed long after it ended waits for the person, who
 * may not be back.
 */
export function dueChange(
  segments: readonly Segment[],
  pomodoro: Pomodoro,
  now: number,
): { action: 'pause'; at: number } | { action: 'resume' } | null {
  const phase = phaseOf(segments, pomodoro, now);
  if (phase.name === 'focus') return null;
  if (segments.at(-1)?.endedAt === null) return { action: 'pause', at: phase.startedAt };
  return phase.leftMs <= 0 && phase.leftMs > -onTime ? { action: 'resume' } : null;
}
