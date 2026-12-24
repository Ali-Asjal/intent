/** What can be changed about a clip. The clip itself is never altered, so every edit can be undone. */
import type { Clock } from '../schedule/blocks';
import { formatTimer } from '../sessions/time';
import { videoFps, type AspectRatio, type Focus } from './timelapse';

/** What each sticker says. All of them carry Intent's mark. The names are kept in saved edits. */
export const stickerParts = {
  none: [],
  classic: ['tag', 'duration', 'date'],
  'tag-duration': ['tag', 'duration'],
  'duration-date': ['duration', 'date'],
  duration: ['duration'],
  tag: ['tag'],
} as const satisfies Record<string, readonly ('tag' | 'duration' | 'date')[]>;
export type Sticker = keyof typeof stickerParts;
export type StickerWords = { tag: string; duration: string; date: string };

export const hasTag = (sticker: Sticker) =>
  (stickerParts[sticker] as readonly string[]).includes('tag');

export type Timer = 'none' | 'timer' | 'stopwatch' | 'clock' | 'ring';

/** The part that is kept, as shares of the clip from 0 to 1. */
export type Trim = { start: number; end: number };

export type Edit = {
  sticker: Sticker;
  /** The words on the sticker's tag, or `null` for the session's own. */
  tag: string | null;
  timer: Timer;
  trim: Trim;
  /** Compared with the unedited clip. */
  speed: number;
  aspectRatio: AspectRatio;
  focus: Focus;
};

/**
 * The base clip as it was made, in the shape it was recorded in. No words are on it: goals are
 * private unless someone adds them.
 */
export const uneditedFor = (aspectRatio: AspectRatio): Edit => ({
  sticker: 'none',
  tag: null,
  timer: 'none',
  trim: { start: 0, end: 1 },
  speed: 1,
  aspectRatio,
  focus: { x: 0.5, y: 0.5 },
});

export function isEdited(edit: Edit, recordedIn: AspectRatio) {
  const unedited = uneditedFor(recordedIn);
  return (
    edit.sticker !== unedited.sticker ||
    edit.tag !== unedited.tag ||
    edit.timer !== unedited.timer ||
    edit.trim.start !== 0 ||
    edit.trim.end !== 1 ||
    edit.speed !== 1 ||
    edit.aspectRatio !== unedited.aspectRatio ||
    edit.focus.x !== unedited.focus.x ||
    edit.focus.y !== unedited.focus.y
  );
}

/** An edit made on a clip that had the wrong shape, for the clip that takes its place. */
export const reshaped = (edit: Edit, from: AspectRatio, to: AspectRatio): Edit => ({
  ...edit,
  aspectRatio: edit.aspectRatio === from ? to : edit.aspectRatio,
  focus: { x: 0.5, y: 0.5 },
});

export const speedRange = { min: 0.5, max: 3, step: 0.1 } as const;

/** The least that can be kept. */
const shortestMs = 500;

/** Moves one end of the kept part, never past the other end or out of the clip. */
export function moveTrim(trim: Trim, edge: keyof Trim, to: number, clipMs: number): Trim {
  const least = Math.min(1, shortestMs / clipMs);
  return edge === 'start'
    ? { ...trim, start: Math.max(0, Math.min(to, trim.end - least)) }
    : { ...trim, end: Math.min(1, Math.max(to, trim.start + least)) };
}

export function editedFrameCount(clipFrames: number, { trim, speed }: Edit): number {
  return Math.max(1, Math.round(((trim.end - trim.start) * clipFrames) / speed));
}

export const editedMs = (clipFrames: number, edit: Edit) =>
  (editedFrameCount(clipFrames, edit) / videoFps) * 1000;

/** Which frame of the clip each frame of the edited video shows. */
export function clipFrameAt(output: number, clipFrames: number, { trim, speed }: Edit): number {
  // The small extra stops 2.9999… from becoming 2.
  const frame = Math.floor(trim.start * clipFrames + output * speed + 1e-6);
  return Math.min(frame, Math.max(0, Math.ceil(trim.end * clipFrames) - 1));
}

/** What the clocks said when a frame was taken. */
export type Moment = {
  /** Focused time so far, without pauses. */
  focusedMs: number;
  /** Seconds after midnight, where the session took place. */
  second: number;
};

export type TimerFace = {
  time: string;
  /** AM or PM, for a 12-hour clock. */
  half: string;
  /** How much of the ring is left, from 0 to 1. */
  left: number | null;
};

const twoDigits = (value: number) => String(value).padStart(2, '0');

export function timerFace(
  timer: Exclude<Timer, 'none'>,
  { focusedMs, second }: Moment,
  totalMs: number,
  clock: Clock,
): TimerFace {
  if (timer === 'clock') {
    const hours = Math.floor(second / 3600);
    const rest = `${twoDigits(Math.floor(second / 60) % 60)}:${twoDigits(second % 60)}`;
    return clock === '24'
      ? { time: `${twoDigits(hours)}:${rest}`, half: '', left: null }
      : {
          time: `${String(hours % 12 || 12)}:${rest}`,
          half: hours < 12 ? 'AM' : 'PM',
          left: null,
        };
  }
  const spent = Math.min(Math.max(0, focusedMs), totalMs);
  if (timer === 'stopwatch') return { time: formatTimer(spent), half: '', left: null };
  return {
    time: formatTimer(totalMs - spent),
    half: '',
    left: timer === 'ring' && totalMs > 0 ? 1 - spent / totalMs : null,
  };
}
