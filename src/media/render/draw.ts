/**
 * Draws an edit's sticker and timer. The live preview, the choices in the studio and the exported
 * file all use this, so that they always agree.
 */
import { logoGlyph, logoGlyphBox } from '@/domain/brand';
import {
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

const serif = "'Instrument Serif', 'Iowan Old Style', 'Palatino Linotype', Palatino, serif";
const sans = 'Satoshi, system-ui, sans-serif';
// Its numbers are all as wide as each other, so a running timer doesn't shake. Satoshi's are only
// when asked, which a canvas can't do.
const timerFont = 'system-ui, sans-serif';
/** The gold of the logo. */
const accent = '#ffc709';

type Font = { weight: number; size: number; family: string; spacing?: number };

const fonts = {
  /** Times, and the small words beside them. */
  time: { weight: 700, size: 76, family: sans, spacing: -2.5 },
  detail: { weight: 500, size: 30, family: sans },
  title: { weight: 400, size: 96, family: serif, spacing: -1.5 },
} satisfies Record<string, Font>;

function setFont(context: Context, { weight, size, family, spacing = 0 }: Font) {
  context.font = `${String(weight)} ${String(size)}px ${family}`;
  context.letterSpacing = `${String(spacing)}px`;
}

/** Writes words, smaller if they would be wider than `most`. Gives back how wide they came out. */
function write(context: Context, font: Font, words: string, x: number, y: number, most: number) {
  setFont(context, font);
  const width = context.measureText(words).width;
  const scale = Math.min(1, most / width);
  if (scale < 1) setFont(context, { ...font, size: font.size * scale });
  context.fillText(words, x, y);
  return width * scale;
}

const { left, right, top, bottom } = logoGlyphBox;
const markWidth = (height: number) => (height * (right - left)) / (bottom - top);

/** The letter of the logo in gold, standing on `y` with its left side at `x`. */
function drawMark(context: Context, x: number, y: number, height: number) {
  const scale = height / (bottom - top);
  context.save();
  context.translate(x - left * scale, y - bottom * scale);
  context.scale(scale, scale);
  context.fillStyle = accent;
  context.fill(new Path2D(logoGlyph));
  context.restore();
}

/** The diamond that dots the letter, around `x` and `y`. */
function drawDiamond(context: Context, x: number, y: number, radius: number) {
  context.save();
  context.fillStyle = accent;
  context.beginPath();
  context.moveTo(x, y - radius);
  context.lineTo(x + radius, y);
  context.lineTo(x, y + radius);
  context.lineTo(x - radius, y);
  context.fill();
  context.restore();
}

type Design = {
  height: number;
  /** Draws it upwards from the bottom left, with this much room across. */
  draw: (context: Context, words: StickerWords, width: number) => void;
};

const designs: Record<Exclude<Sticker, 'none'>, Design> = {
  // Signed at the foot of the picture: the letter, then what was done beside it.
  classic: {
    height: 120,
    draw(context, { tag, duration, date }, width) {
      const x = markWidth(120) + 28;
      drawMark(context, 0, 0, 120);
      write(context, fonts.time, duration, x, -50, width - x);
      const room = width - x - 36;
      const wide = write(context, fonts.detail, tag, x, -4, room / 2);
      drawDiamond(context, x + wide + 18, -14, 6);
      write(context, fonts.detail, date, x + wide + 36, -4, room - wide);
    },
  },
  // The work as a title, ended by the diamond.
  'tag-duration': {
    height: 134,
    draw(context, { tag, duration }, width) {
      const mark = markWidth(84);
      const wide = write(context, fonts.title, tag, 0, -58, width - mark - 70);
      drawDiamond(context, wide + 20, -67, 10);
      write(context, fonts.detail, `${duration} focused`, 2, -4, width - mark - 40);
      drawMark(context, width - mark, 0, 84);
    },
  },
  // A ruled line with the letter set into it.
  'duration-date': {
    height: 122,
    draw(context, { duration, date }, width) {
      const line = -86;
      const gap = 40;
      context.save();
      context.strokeStyle = 'rgba(255,255,255,0.6)';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(0, line);
      context.lineTo(width / 2 - gap, line);
      context.moveTo(width / 2 + gap, line);
      context.lineTo(width, line);
      context.stroke();
      context.restore();
      drawMark(context, (width - markWidth(72)) / 2, line + 36, 72);
      const half = width / 2 - gap;
      write(context, { ...fonts.time, size: 52, spacing: -1.5 }, duration, 0, -6, half);
      context.textAlign = 'right';
      write(context, fonts.detail, date, width, -8, half);
      context.textAlign = 'left';
    },
  },
  // The tile of the logo, made wide enough for the time.
  duration: {
    height: 104,
    draw(context, { duration }) {
      const font: Font = { ...fonts.time, size: 50, spacing: -1.5 };
      setFont(context, font);
      const start = 28 + markWidth(64) + 22;
      const width = start + context.measureText(duration).width + 32;
      context.save();
      context.beginPath();
      context.roundRect(1.5, -102.5, width, 101, 28);
      context.fillStyle = '#050505';
      context.fill();
      context.shadowColor = 'transparent';
      context.strokeStyle = accent;
      context.lineWidth = 3;
      context.stroke();
      context.restore();
      drawMark(context, 28, -20, 64);
      write(context, font, duration, start, -34, width);
    },
  },
  // As in the front of a book: the letter over whose it is.
  tag: {
    height: 172,
    draw(context, { tag }, width) {
      drawMark(context, (width - markWidth(80)) / 2, -92, 80);
      context.textAlign = 'center';
      write(context, { ...fonts.title, size: 80 }, tag, width / 2, -14, width);
      context.textAlign = 'left';
    },
  },
};

/** Draws a sticker along the foot of a space `width` across, starting at `x` and `foot`. */
function drawStickerAt(
  context: Context,
  sticker: Exclude<Sticker, 'none'>,
  words: StickerWords,
  { x, foot, width, unit }: { x: number; foot: number; width: number; unit: number },
) {
  context.save();
  context.translate(x, foot);
  context.scale(unit, unit);
  context.textAlign = 'left';
  context.textBaseline = 'alphabetic';
  context.fillStyle = '#fff';
  context.shadowColor = 'rgba(0,0,0,0.4)';
  context.shadowBlur = 12 * unit;
  designs[sticker].draw(context, words, width / unit);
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

  context.font = `600 ${left === null ? '92' : '54'}px ${timerFont}`;
  const width = context.measureText(time).width;
  context.textAlign = 'left';
  const small = `700 34px ${timerFont}`;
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
    const foot = height - inset;
    const side = 60 * unit;
    shade(context, width, height, foot - (designs[edit.sticker].height + 80) * unit);
    drawStickerAt(context, edit.sticker, extras.words, {
      x: side,
      foot,
      width: width - side * 2,
      unit,
    });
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
    if (choice.sticker === 'none') return;
    const side = 44 * unit;
    drawStickerAt(context, choice.sticker, extras.words, {
      x: side,
      // In the middle, and as wide as the picture, so that each shows where it sits across it.
      foot: (height + designs[choice.sticker].height * unit) / 2,
      width: width - side * 2,
      unit,
    });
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
