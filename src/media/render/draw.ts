/**
 * Draws an edit's sticker and timer. The live preview, the choices in the studio and the exported
 * file all use this, so that they always agree.
 */
import {
  stickerParts,
  timerFace,
  type Edit,
  type Moment,
  type Sticker,
  type StickerWords,
  type Timer,
} from '@/domain/timelapse/edit';
import type { Clock } from '@/domain/schedule/blocks';
import type { Extras } from './renderer';

export type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

const serif = "'Palatino Linotype', 'Iowan Old Style', Palatino, P052, 'Book Antiqua', serif";
const sans = 'system-ui, sans-serif';
const accent = '#e9ab55';

const lines = {
  tag: { size: 34, height: 48, font: `800 34px ${sans}`, spacing: 3 },
  duration: { size: 92, height: 98, font: `600 92px ${serif}`, spacing: -1 },
  date: { size: 26, height: 42, font: `700 26px ${sans}`, spacing: 1.5 },
  brand: { size: 56, height: 66, font: `500 56px ${serif}`, spacing: 0 },
};

function writeLine(context: Context, kind: keyof typeof lines, text: string, y: number) {
  const { font, spacing } = lines[kind];
  context.font = font;
  context.letterSpacing = `${String(spacing)}px`;
  context.fillText(text, 0, y);
}

const stickerHeight = (sticker: Sticker) =>
  stickerParts[sticker].reduce((sum, part) => sum + lines[part].height, lines.brand.height);

/** Draws a sticker around the middle of `x`, with its bottom edge at `bottom`. */
function drawStickerAt(
  context: Context,
  sticker: Sticker,
  words: StickerWords,
  { x, bottom, unit }: { x: number; bottom: number; unit: number },
) {
  if (sticker === 'none') return;
  context.save();
  context.translate(x, bottom);
  context.scale(unit, unit);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = '#fff';
  context.shadowColor = 'rgba(0,0,0,0.45)';
  context.shadowBlur = 14 * unit;

  let y = -stickerHeight(sticker);
  for (const part of stickerParts[sticker]) {
    const text = part === 'duration' ? words[part] : words[part].toUpperCase();
    writeLine(context, part, text, y + lines[part].height / 2);
    y += lines[part].height;
  }
  // The name ends in a dot of the accent colour, so it is drawn in two parts.
  context.font = lines.brand.font;
  context.letterSpacing = '0px';
  const name = context.measureText('Intent').width;
  const dot = context.measureText('.').width;
  context.textAlign = 'left';
  const middle = y + lines.brand.height / 2;
  context.fillText('Intent', -(name + dot) / 2, middle);
  context.fillStyle = accent;
  context.fillText('.', (name - dot) / 2, middle);
  context.restore();
}

const ringRadius = 130;
const timerHeight = (timer: Timer) => (timer === 'ring' ? ringRadius * 2 + 10 : 100);

/** Draws a timer around the middle of `x` and `y`. */
function drawTimerAt(
  context: Context,
  timer: Timer,
  moment: Moment,
  totalMs: number,
  clock: Clock,
  { x, y, unit }: { x: number; y: number; unit: number },
) {
  if (timer === 'none') return;
  const { time, half, left } = timerFace(timer, moment, totalMs, clock);
  context.save();
  context.translate(x, y);
  context.scale(unit, unit);
  context.textBaseline = 'middle';
  context.fillStyle = '#fff';
  context.shadowColor = 'rgba(0,0,0,0.45)';
  context.shadowBlur = 14 * unit;

  if (left !== null) {
    context.lineWidth = 7;
    context.lineCap = 'round';
    context.strokeStyle = 'rgba(255,255,255,0.25)';
    context.beginPath();
    context.arc(0, 0, ringRadius, 0, Math.PI * 2);
    context.stroke();
    if (left > 0) {
      context.strokeStyle = '#fff';
      context.beginPath();
      context.arc(0, 0, ringRadius, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2);
      context.stroke();
    }
  }

  context.font = `600 ${left === null ? '92' : '54'}px ${sans}`;
  const width = context.measureText(time).width;
  context.textAlign = 'left';
  const small = `700 34px ${sans}`;
  const gap = 12;
  let halfWidth = 0;
  if (half) {
    context.save();
    context.font = small;
    halfWidth = context.measureText(half).width + gap;
    context.restore();
  }
  const from = -(width + halfWidth) / 2;
  context.fillText(time, from, 0);
  if (half) {
    context.font = small;
    context.fillText(half, from + width + gap, 18);
  }
  context.restore();
}

function shade(context: Context, width: number, from: number, to: number) {
  const gradient = context.createLinearGradient(0, from, 0, to);
  gradient.addColorStop(0, 'rgba(0,0,0,0.5)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  context.fillStyle = gradient;
  context.fillRect(0, Math.min(from, to), width, Math.abs(to - from));
}

/** Draws the timer at the top and the sticker at the bottom of a picture that is already there. */
export function drawExtras(
  context: Context,
  width: number,
  height: number,
  edit: Pick<Edit, 'sticker' | 'timer'>,
  extras: Extras,
  clipFrame: number,
) {
  const unit = Math.min(width, height) / 1080;
  // Tall videos are posted where buttons cover the top and bottom, so everything sits further in.
  const inset = height > width ? 0.12 * height : 60 * unit;
  const moment = extras.moments[Math.min(clipFrame, extras.moments.length - 1)];

  if (edit.timer !== 'none' && moment) {
    const tall = timerHeight(edit.timer) * unit;
    shade(context, width, 0, inset + tall + 80 * unit);
    drawTimerAt(context, edit.timer, moment, extras.totalMs, extras.clock, {
      x: width / 2,
      y: inset + tall / 2,
      unit,
    });
  }
  if (edit.sticker !== 'none') {
    const bottom = height - inset;
    shade(context, width, height, bottom - (stickerHeight(edit.sticker) + 80) * unit);
    drawStickerAt(context, edit.sticker, extras.words, { x: width / 2, bottom, unit });
  }
}

/** Draws one sticker or timer in the middle of a small canvas, to choose it by. */
export function drawChoice(
  context: Context,
  width: number,
  height: number,
  choice: { sticker: Sticker } | { timer: Timer },
  extras: Extras,
) {
  context.clearRect(0, 0, width, height);
  // Sized for the tallest, so that the choices can be compared.
  const unit = height / 330;
  if ('sticker' in choice) {
    const bottom = (height + stickerHeight(choice.sticker) * unit) / 2;
    drawStickerAt(context, choice.sticker, extras.words, { x: width / 2, bottom, unit });
    return;
  }
  const moment = extras.moments[Math.floor(extras.moments.length / 3)];
  if (!moment) return;
  drawTimerAt(context, choice.timer, moment, extras.totalMs, extras.clock, {
    x: width / 2,
    y: height / 2,
    unit,
  });
}
