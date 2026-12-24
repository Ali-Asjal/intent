'use client';

import { Ban, Rabbit, Turtle } from 'lucide-react';
import { Tabs } from 'radix-ui';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cn } from '@/components/ui/cn';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  editedMs,
  hasTag,
  speedRange,
  type Edit,
  type Sticker,
  type Timer,
} from '@/domain/timelapse/edit';
import { tagLength } from '@/domain/goals/tag';
import { cropAxis, type AspectRatio } from '@/domain/timelapse/timelapse';
import { drawChoice } from '@/media/render/draw';
import { loadPageFonts } from '@/media/render/fonts';
import type { Player } from '@/media/render/player';
import type { Extras } from '@/media/render/renderer';
import { formatClip } from './format';
import { TrimTab } from './trim-tab';

const stickers: { value: Sticker; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'classic', label: 'Signature' },
  { value: 'tag-duration', label: 'Headline' },
  { value: 'duration-date', label: 'Ruled' },
  { value: 'duration', label: 'Seal' },
  { value: 'tag', label: 'Bookplate' },
];

const timers: { value: Timer; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'timer', label: 'Timer' },
  { value: 'stopwatch', label: 'Stopwatch' },
  { value: 'clock', label: 'Clock' },
  { value: 'ring', label: 'Ring' },
];

const ratios: { value: AspectRatio; label: string; shape: string }[] = [
  { value: '16:9', label: 'Landscape', shape: 'h-9 w-16' },
  { value: '9:16', label: 'Portrait', shape: 'h-16 w-9' },
  { value: '1:1', label: 'Square', shape: 'size-13' },
];

const tabs = ['Stickers', 'Timers', 'Trim', 'Speed', 'Ratio'] as const;
const speedMarks = [0.5, 1, 2, 3];

type EditorTabsProps = {
  edit: Edit;
  extras: Extras;
  player: Player;
  url: string;
  /** The shape of the clip before any edit. */
  recordedIn: AspectRatio;
  onChange: (changes: Partial<Edit>) => void;
};

/** Everything that can be changed about a clip. Each change shows in the preview at once. */
export function EditorTabs({
  edit,
  extras,
  player,
  url,
  recordedIn,
  onChange,
}: Readonly<EditorTabsProps>) {
  const clipFrames = extras.moments.length;
  const clipMs = editedMs(clipFrames, { ...edit, trim: { start: 0, end: 1 }, speed: 1 });
  const panels: Record<(typeof tabs)[number], ReactNode> = {
    Stickers: (
      <>
        <Choices label="Sticker">
          {stickers.map(({ value, label }) => (
            <Choice
              key={value}
              label={label}
              selected={edit.sticker === value}
              onSelect={() => {
                onChange({ sticker: value });
              }}
            >
              {value === 'none' ? <None /> : <Art choice={{ sticker: value }} extras={extras} />}
            </Choice>
          ))}
        </Choices>
        {hasTag(edit.sticker) && (
          <TagField tag={edit.tag} shown={extras.words.tag} onChange={onChange} />
        )}
      </>
    ),
    Timers: (
      <Choices label="Timer">
        {timers.map(({ value, label }) => (
          <Choice
            key={value}
            label={label}
            selected={edit.timer === value}
            onSelect={() => {
              onChange({ timer: value });
            }}
          >
            {value === 'none' ? <None /> : <Art choice={{ timer: value }} extras={extras} />}
          </Choice>
        ))}
      </Choices>
    ),
    Trim: (
      <TrimTab
        player={player}
        url={url}
        trim={edit.trim}
        clipMs={clipMs}
        onChange={(trim) => {
          onChange({ trim });
        }}
      />
    ),
    Speed: (
      <SpeedTab
        speed={edit.speed}
        lengthMs={editedMs(clipFrames, edit)}
        onChange={(speed) => {
          onChange({ speed });
        }}
      />
    ),
    Ratio: <RatioTab edit={edit} recordedIn={recordedIn} onChange={onChange} />,
  };

  return (
    <Tabs.Root
      defaultValue="Stickers"
      className="flex flex-col gap-4 rounded-2xl bg-raised p-3 shadow-lift"
    >
      <Tabs.List aria-label="Edit the clip" className="flex rounded-xl bg-muted p-1">
        {tabs.map((tab) => (
          <Tabs.Trigger
            key={tab}
            value={tab}
            className="h-9 min-w-0 flex-1 cursor-pointer rounded-lg text-xs font-medium text-muted-foreground transition-colors hover:text-foreground data-[state=active]:bg-raised data-[state=active]:text-foreground data-[state=active]:shadow-lift sm:text-sm pointer-coarse:h-11"
          >
            {tab}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      {tabs.map((tab) => (
        <Tabs.Content
          key={tab}
          value={tab}
          className="flex min-h-64 flex-col gap-4 data-[state=inactive]:hidden"
        >
          {panels[tab]}
        </Tabs.Content>
      ))}
    </Tabs.Root>
  );
}

function Choices({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-3 gap-2">
      {children}
    </div>
  );
}

type ChoiceProps = {
  label: string;
  selected: boolean;
  onSelect: () => void;
  children: ReactNode;
};

function Choice({ label, selected, onSelect, children }: Readonly<ChoiceProps>) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className="group flex cursor-pointer flex-col gap-1.5 rounded-xl"
      onClick={onSelect}
    >
      <span
        className={cn(
          // Dark in both themes, because the words are always white on the video.
          'flex aspect-video w-full items-center justify-center overflow-hidden rounded-xl border bg-[#1c1912] text-white/70 transition-colors group-hover:bg-[#2b271d]',
          selected && 'border-highlight outline-1 outline-highlight',
        )}
      >
        {children}
      </span>
      <span
        className={cn(
          'w-full text-center text-xs',
          selected ? 'font-semibold' : 'text-muted-foreground',
        )}
      >
        {label}
      </span>
    </button>
  );
}

const None = () => <Ban aria-hidden className="size-5" />;

/** A sticker or timer as it will look on the video. */
function Art({
  choice,
  extras,
}: Readonly<{ choice: { sticker: Sticker } | { timer: Timer }; extras: Extras }>) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    let gone = false;
    const draw = () => {
      if (!gone) drawChoice(context, 384, 216, choice, extras);
    };
    draw();
    void loadPageFonts().then(draw);
    return () => {
      gone = true;
    };
  });
  return <canvas ref={canvas} aria-hidden width={384} height={216} className="size-full" />;
}

function TagField({
  tag,
  shown,
  onChange,
}: Readonly<{
  tag: string | null;
  shown: string;
  onChange: (changes: Partial<Edit>) => void;
}>) {
  const id = useId();
  return (
    <div className="flex items-center gap-3">
      <Label htmlFor={id}>Tag</Label>
      <Input
        id={id}
        maxLength={tagLength}
        value={shown}
        onChange={(event) => {
          onChange({ tag: event.target.value });
        }}
        onBlur={() => {
          // Emptied, so back to the session's own.
          if (tag?.trim() === '') onChange({ tag: null });
        }}
      />
    </div>
  );
}

function SpeedTab({
  speed,
  lengthMs,
  onChange,
}: Readonly<{ speed: number; lengthMs: number; onChange: (speed: number) => void }>) {
  const { min, max, step } = speedRange;
  return (
    <div className="my-auto flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <Turtle aria-hidden className="size-5 shrink-0 text-muted-foreground" />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <input
            type="range"
            aria-label="Speed"
            aria-valuetext={`${speed.toFixed(1)} times`}
            min={min}
            max={max}
            step={step}
            className="h-5 w-full cursor-pointer accent-primary"
            value={speed}
            onChange={(event) => {
              onChange(Math.round(Number(event.target.value) * 10) / 10);
            }}
          />
          {/* In from the edges by half the slider's thumb, so that they line up with it. */}
          <div aria-hidden className="relative mx-2 h-4 text-xs text-muted-foreground tabular-nums">
            {speedMarks.map((mark) => (
              <span
                key={mark}
                className="absolute -translate-x-1/2"
                style={{ left: `${String(((mark - min) / (max - min)) * 100)}%` }}
              >
                {mark}×
              </span>
            ))}
          </div>
        </div>
        <Rabbit aria-hidden className="size-5 shrink-0 text-muted-foreground" />
      </div>
      <p className="flex justify-between text-sm text-muted-foreground">
        <span>
          Speed{' '}
          <strong className="font-semibold text-foreground tabular-nums">
            {speed.toFixed(1)}×
          </strong>
        </span>
        <span>
          Clip{' '}
          <strong className="font-semibold text-foreground tabular-nums">
            {formatClip(lengthMs)}
          </strong>
        </span>
      </p>
    </div>
  );
}

function RatioTab({
  edit,
  recordedIn,
  onChange,
}: Readonly<Pick<EditorTabsProps, 'edit' | 'recordedIn' | 'onChange'>>) {
  const id = useId();
  const axis = cropAxis(recordedIn, edit.aspectRatio);
  return (
    <>
      <Choices label="Shape">
        {ratios.map(({ value, label, shape }) => (
          <Choice
            key={value}
            label={`${label} ${value}`}
            selected={edit.aspectRatio === value}
            onSelect={() => {
              // From the middle again, because another shape is cut the other way.
              onChange({ aspectRatio: value, focus: { x: 0.5, y: 0.5 } });
            }}
          >
            <span
              aria-hidden
              className={cn('scale-75 rounded-md border-2 border-current', shape)}
            />
          </Choice>
        ))}
      </Choices>
      {axis && (
        <div className="flex items-center gap-3">
          <Label htmlFor={id} className="shrink-0">
            Crop position
          </Label>
          <input
            id={id}
            type="range"
            min={0}
            max={100}
            className="min-w-0 flex-1 cursor-pointer accent-primary"
            value={Math.round(edit.focus[axis] * 100)}
            onChange={(event) => {
              onChange({ focus: { x: 0.5, y: 0.5, [axis]: Number(event.target.value) / 100 } });
            }}
          />
        </div>
      )}
    </>
  );
}
