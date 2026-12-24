'use client';

import { useDraggable } from '@dnd-kit/core';
import { Circle, CircleCheck, Plus, Repeat as RepeatIcon } from 'lucide-react';
import { Fragment, useId, useLayoutEffect, useState, type KeyboardEvent } from 'react';
import { cn } from '@/components/ui/cn';
import type { Block } from '@/contracts/blocks';
import { addDays, type LocalDate } from '@/domain/schedule/calendar';
import { defaultLength, placeAt, resizeTo, step } from '@/domain/schedule/grid';
import { dayMinutes, layoutDay, shortestShown, type Timed } from '@/domain/schedule/layout';
import { coversDay, layoutSpans } from '@/domain/schedule/spans';
import { useTimeFormat } from '../settings/use-clock';
import { fillOf, kindLabels, spokenStart, type CalendarBlock } from './block-style';
import type { GridElements } from './grid-elements';
import { dayFormat, daySpan } from './format';
import { keyOf } from './requests';
import { useDaySelection } from './use-day-selection';
import { useTimeSelection } from './use-time-selection';

const hourHeight = 48;
const hours = Array.from({ length: 24 }, (_, hour) => hour);
const percent = (minutes: number) => `${String((minutes / dayMinutes) * 100)}%`;

/** A place on the calendar. Both times are `null` for all day. */
export type Slot = {
  date: LocalDate;
  /** The last day, for a block covering more than one. */
  endDate?: LocalDate | null;
  startMinute: number | null;
  durationMin: number | null;
};

/** Where a block is about to go, shown before it is saved. */
export type Preview = Slot & { title: string; fill: string };

type TimeGridProps = {
  days: LocalDate[];
  today: LocalDate;
  nowMinute: number;
  blocks: CalendarBlock[];
  preview: Preview | null;
  elements: GridElements;
  /** A card is open, so pressing the grid only closes it. */
  busy: boolean;
  onOpen: (block: Block, element: HTMLElement) => void;
  onCreate: (slot: Slot) => void;
  onShowDay: (date: LocalDate) => void;
  onToggle: (block: Block) => void;
  /** Keyboard moving and resizing: each call shows a new position. */
  onAdjust: (block: Block, slot: Slot) => void;
  onCommit: () => void;
  onCancel: () => void;
};

/** Where to scroll to, in pixels, to show the current time with some room above it. */
export const scrollFor = (nowMinute: number) => (Math.max(0, nowMinute - 90) / 60) * hourHeight;

const newBlockFill = fillOf({ color: null, goalColor: null, kind: 'EVENT', completed: false });

export function TimeGrid(props: Readonly<TimeGridProps>) {
  const { days, today, nowMinute, blocks, preview, elements } = props;
  const instructions = useId();
  const { formatHour } = useTimeFormat();
  const columns = {
    gridTemplateColumns: `var(--hours) repeat(${String(days.length)}, minmax(0, 1fr))`,
  };

  // Opens near the current time, or at the start of a working day.
  useLayoutEffect(() => {
    elements.scrollTo(days.includes(today) ? scrollFor(nowMinute) : 7 * hourHeight);
    // Only once: moving to another day or week stays at the same time of day.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Starts at today where a week is wider than the screen.
  const several = days.length > 1;
  useLayoutEffect(() => {
    if (several && days.includes(today)) elements.bringDay(today);
    // Only on opening the week, not each time its days change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [several]);

  return (
    <div
      ref={(element) => {
        elements.setScroller(element);
      }}
      className={cn(
        'min-h-0 flex-1 scroll-pt-28 scroll-pb-36 scroll-pl-11 overflow-auto overscroll-contain rounded-t-xl max-lg:scroll-pb-4',
        // Sideways turns the page here, which the browser would take as going back. Not where the
        // week has to scroll that way.
        several ? 'md:touch-pan-y' : 'touch-pan-y',
      )}
    >
      <p id={instructions} className="sr-only">
        Arrow keys move this block and Shift with up or down changes its length. Press Enter to save
        or Escape to cancel. Press Enter without moving it to edit it.
      </p>
      <div
        className={cn(
          'flex min-h-full flex-col [--hours:2.75rem] sm:[--hours:3.5rem]',
          several && 'min-w-[44rem]',
        )}
      >
        <div
          ref={(element) => {
            elements.setHeader(element);
          }}
          className="sticky top-0 z-20 grid border-b bg-card"
          style={columns}
        >
          {/* On phones the page's title says which day it is. */}
          <span className={cn('sticky left-0 z-20 bg-card', !several && 'max-sm:hidden')} />
          {days.map((day) => (
            <h2
              key={day}
              aria-current={day === today ? 'date' : undefined}
              className={cn(
                'border-l py-2 text-center text-sm font-medium whitespace-nowrap pointer-coarse:py-1',
                !several && 'max-sm:hidden',
                day === today ? 'text-highlight' : 'text-muted-foreground',
              )}
            >
              <button
                type="button"
                className="cursor-pointer rounded-md px-1 hover:bg-muted sm:px-2 pointer-coarse:min-h-10"
                onClick={() => {
                  props.onShowDay(day);
                }}
              >
                {dayFormat.format(day)}
              </button>
            </h2>
          ))}
          <span className="sticky left-0 z-20 flex items-center justify-end self-stretch bg-card pr-2 text-xs whitespace-nowrap text-muted-foreground">
            All day
          </span>
          <AllDayRow instructions={instructions} {...props} />
        </div>

        <div className="grid shrink-0" style={{ ...columns, height: 24 * hourHeight }}>
          <div aria-hidden className="sticky left-0 z-[15] bg-card">
            {hours.slice(1).map((hour) => (
              <span
                key={hour}
                className="absolute right-2 -translate-y-1/2 text-xs whitespace-nowrap text-muted-foreground"
                style={{ top: hour * hourHeight }}
              >
                {formatHour(hour)}
              </span>
            ))}
          </div>
          {days.map((day, index) => (
            <DayColumn
              key={day}
              day={day}
              index={index}
              instructions={instructions}
              timed={blocks.flatMap((block) =>
                block.date === day && block.startMinute !== null && block.durationMin !== null
                  ? {
                      block,
                      startMinute: block.startMinute,
                      durationMin: block.durationMin,
                    }
                  : [],
              )}
              {...props}
              preview={preview?.date === day && preview.startMinute !== null ? preview : null}
            />
          ))}
        </div>

        {/*
         * On wide screens the grid runs on to the bottom, so that the last hours can scroll clear of
         * the dock. On others it ends with the day, above the dock.
         */}
        <div
          aria-hidden
          data-testid="after-midnight"
          className="grid min-h-36 flex-1 max-lg:min-h-3 max-lg:flex-none"
          style={columns}
        >
          <div className="sticky left-0 z-[15] bg-card">
            <span className="absolute right-2 -translate-y-1/2 text-xs whitespace-nowrap text-muted-foreground">
              {formatHour(24)}
            </span>
          </div>
          {days.map((day) => (
            <div key={day} className="border-t border-l bg-background/40" />
          ))}
        </div>
      </div>
    </div>
  );
}

/** Blocks with no time, drawn as bars across the days they cover. */
function AllDayRow({ instructions, ...props }: TimeGridProps & { instructions: string }) {
  const { days, blocks, preview } = props;
  const bars = layoutSpans(
    blocks.filter((block) => block.startMinute === null),
    days,
  );
  // One line more than the bars need, to leave room for adding.
  const lines = Math.max(0, ...bars.map((bar) => bar.lane + 1)) + 1;
  const planned = preview?.startMinute === null ? preview : null;
  const select = (first: LocalDate, last: LocalDate) => {
    props.onCreate({
      date: first,
      endDate: last > first ? last : null,
      startMinute: null,
      durationMin: null,
    });
  };
  const { selected, setSurface, cellProps } = useDaySelection(
    props.elements.allDay,
    props.busy,
    select,
  );
  const marked = (day: LocalDate) =>
    selected
      ? day >= selected[0] && day <= selected[1]
      : planned !== null && coversDay(planned, day);

  return (
    <div
      ref={setSurface}
      className="grid max-h-32 overflow-y-auto border-t"
      style={{
        gridColumn: '2 / -1',
        gridTemplateColumns: `repeat(${String(days.length)}, minmax(0, 1fr))`,
        gridAutoRows: 'minmax(1.5rem, auto)',
      }}
    >
      {days.map((day, index) => (
        <div
          key={day}
          ref={(element) => {
            props.elements.setAllDay(day, element);
          }}
          role="group"
          aria-label={`All day, ${dayFormat.format(day)}`}
          className={cn(
            'flex min-h-9 flex-col justify-end border-l',
            marked(day) && 'bg-primary/15',
          )}
          style={{ gridColumn: index + 1, gridRow: `1 / span ${String(lines)}` }}
        >
          <button
            type="button"
            aria-label={`Add an all-day block on ${dayFormat.format(day)}`}
            className="flex flex-1 cursor-pointer items-end justify-center rounded-md text-muted-foreground opacity-0 hover:bg-muted hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-60"
            {...cellProps(day)}
          >
            <Plus aria-hidden className="mb-1 size-4" />
          </button>
        </div>
      ))}
      {bars.map((bar) => (
        <BlockCard
          key={keyOf(bar.item)}
          block={bar.item}
          instructions={instructions}
          {...props}
          place={{
            gridColumn: `${String(bar.start + 1)} / span ${String(bar.length)}`,
            gridRow: bar.lane + 1,
          }}
        />
      ))}
    </div>
  );
}

type DayColumnProps = TimeGridProps & {
  day: LocalDate;
  index: number;
  instructions: string;
  timed: (Timed & { block: CalendarBlock })[];
};

function DayColumn({
  day,
  index,
  instructions,
  timed,
  preview,
  days,
  today,
  nowMinute,
  elements,
  ...props
}: DayColumnProps) {
  const { formatTime, timeRange } = useTimeFormat();
  const { selection, setSurface, surfaceProps } = useTimeSelection({
    day,
    elements,
    busy: props.busy,
    onSelect: (slot) => {
      props.onCreate({ date: day, ...slot });
    },
  });
  // The keyboard's equivalent: a range moved with the arrow keys.
  const [cursor, setCursor] = useState<Timed>({ startMinute: 9 * 60, durationMin: defaultLength });
  const [focused, setFocused] = useState(false);
  const shown = selection ?? (focused ? cursor : null);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const direction = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    const across = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (direction !== undefined) {
      event.preventDefault();
      const next = event.shiftKey
        ? resizeTo(cursor.startMinute, cursor.startMinute + cursor.durationMin + direction * step)
        : placeAt(cursor.startMinute + direction * step, cursor.durationMin);
      setCursor(next);
      // Keeps the chosen time on screen.
      elements.reveal((next.startMinute / 60) * hourHeight, hourHeight * 2);
    } else if (across !== undefined) {
      event.preventDefault();
      const other = days[index + across];
      if (other) elements.focusDay(other);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      props.onCreate({ date: day, ...cursor });
    }
  }

  return (
    <div
      ref={(element) => {
        elements.setColumn(day, element);
      }}
      role="group"
      aria-label={dayFormat.format(day)}
      className="relative border-l"
    >
      {[
        [0, 7],
        [20, 24],
      ].map(([from = 0, to = 0]) => (
        <div
          key={from}
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bg-background/40"
          style={{ top: from * hourHeight, height: (to - from) * hourHeight }}
        />
      ))}
      {hours.slice(1).map((hour) => (
        <div
          key={hour}
          aria-hidden
          className="pointer-events-none absolute inset-x-0 border-t"
          style={{ top: hour * hourHeight }}
        />
      ))}

      {/* Empty time, below the blocks: drag or use the keyboard to add one. */}
      <div
        ref={setSurface}
        data-surface
        role="application"
        tabIndex={0}
        aria-label={`Add a block on ${dayFormat.format(day)} at ${timeRange(cursor.startMinute, cursor.durationMin)}. Arrow keys choose the time, Shift with arrows the length, Enter adds it.`}
        className="absolute inset-0 -outline-offset-2 select-none [-webkit-touch-callout:none]"
        onFocus={(event) => {
          // A mouse press also focuses; the cursor is only for the keyboard.
          setFocused(event.currentTarget.matches(':focus-visible'));
        }}
        onBlur={() => {
          setFocused(false);
        }}
        onKeyDown={(event) => {
          // Escape puts the cursor away.
          setFocused(event.key !== 'Escape');
          onKeyDown(event);
        }}
        {...surfaceProps}
      />

      {layoutDay(timed).map(({ item, column, columns, span, endMinute }) => {
        const left = percent((column / columns) * dayMinutes);
        return (
          <Fragment key={keyOf(item.block)}>
            <BlockCard
              block={item.block}
              instructions={instructions}
              days={days}
              {...props}
              style={{
                top: percent(item.startMinute),
                height: percent(endMinute - item.startMinute),
                left,
                width: percent((span / columns) * dayMinutes),
              }}
            />
            {/* When the work was really done, which can begin early or run over. */}
            {item.block.result?.work.map((work) => (
              <span
                key={work.startMinute}
                aria-hidden
                data-testid="worked"
                className="pointer-events-none absolute z-[5] ml-0.5 min-h-1 w-1 rounded-full bg-foreground"
                style={{
                  top: percent(work.startMinute),
                  height: percent(work.durationMin),
                  left,
                }}
              />
            ))}
          </Fragment>
        );
      })}

      {shown && <Ghost slot={shown} title="New block" fill={newBlockFill} />}
      {preview?.startMinute != null && preview.durationMin !== null && (
        <Ghost
          slot={{ startMinute: preview.startMinute, durationMin: preview.durationMin }}
          title={preview.title}
          fill={preview.fill}
        />
      )}

      {day === today && (
        <div
          data-testid="now-line"
          className="pointer-events-none absolute inset-x-0 z-10 h-0.5 -translate-y-1/2 bg-alert"
          style={{ top: percent(nowMinute) }}
        >
          <span aria-hidden className="absolute -top-1 -left-1 size-2.5 rounded-full bg-alert" />
          <span className="sr-only">Current time {formatTime(nowMinute)}</span>
        </div>
      )}
    </div>
  );
}

/** Where a block is about to go. It looks like the block, lifted off the page. */
function Ghost({ slot, title, fill }: { slot: Timed; title: string; fill: string }) {
  // Too short for two lines. The time comes first, because it is what is being chosen.
  const short = slot.durationMin < 45;
  const { timeRange } = useTimeFormat();
  const time = timeRange(slot.startMinute, slot.durationMin);
  return (
    <div
      aria-hidden
      data-testid="preview"
      className={cn(
        'pointer-events-none absolute inset-x-px z-10 flex overflow-hidden rounded-md px-1.5 text-xs shadow-float ring-2 ring-ring',
        short ? 'items-center gap-2 leading-none whitespace-nowrap' : 'flex-col',
        fill,
      )}
      style={{
        top: percent(slot.startMinute),
        height: percent(Math.max(slot.durationMin, shortestShown)),
      }}
    >
      <span className={cn('truncate font-medium', short && 'order-last')}>{title}</span>
      <span className="shrink-0 tabular-nums">{time}</span>
    </div>
  );
}

type BlockCardProps = Pick<
  TimeGridProps,
  'onOpen' | 'onAdjust' | 'onCommit' | 'onCancel' | 'onToggle' | 'days'
> & {
  block: CalendarBlock;
  instructions: string;
  /** Position within a day's hours. All-day blocks have none. */
  style?: { top: string; height: string; left: string; width: string };
  /** Position of an all-day bar in its row. */
  place?: { gridColumn: string; gridRow: number };
};

function BlockCard({
  block,
  instructions,
  style,
  place,
  days,
  onOpen,
  onAdjust,
  onCommit,
  onCancel,
  onToggle,
}: BlockCardProps) {
  const key = keyOf(block);
  // Work that was done stays where it was done.
  const recorded = block.sessionId !== undefined;
  const {
    setNodeRef: setMoveRef,
    listeners: moveListeners,
    isDragging,
  } = useDraggable({ id: `move:${key}`, data: { type: 'move', block }, disabled: recorded });
  const { setNodeRef: setResizeRef, listeners: resizeListeners } = useDraggable({
    id: `resize:${key}`,
    data: { type: 'resize', block },
    disabled: recorded,
  });
  // Where the arrow keys have put it so far, until saved or cancelled.
  const [adjusted, setAdjusted] = useState<Slot | null>(null);
  const { timeRange } = useTimeFormat();
  const time = timeRange(block.startMinute, block.durationMin);
  const result = block.result?.label;
  // Too short for two lines, so the time follows the title.
  const short = block.durationMin !== null && block.durationMin < 45;

  function onKeyDown(event: KeyboardEvent) {
    if (recorded) return;
    if (event.key === 'Escape' && adjusted) {
      event.preventDefault();
      setAdjusted(null);
      onCancel();
      return;
    }
    const vertical = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    const across = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (vertical === undefined && across === undefined) return;
    event.preventDefault();

    const current: Slot = adjusted ?? block;
    let next = current;
    if (across !== undefined) {
      const date = addDays(current.date, across);
      const endDate = current.endDate && addDays(current.endDate, across);
      // As long as some of it stays on screen.
      if (days.some((day) => coversDay({ date, endDate }, day))) {
        next = { ...current, date, endDate };
      }
    } else if (vertical !== undefined && current.startMinute !== null) {
      const length = current.durationMin ?? defaultLength;
      const times = event.shiftKey
        ? resizeTo(current.startMinute, current.startMinute + length + vertical * step)
        : placeAt(current.startMinute + vertical * step, length);
      next = { ...current, ...times };
    }
    if (next === current) return;
    setAdjusted(next);
    onAdjust(block, next);
  }

  return (
    <div
      className={cn(
        style ? 'absolute p-px' : 'relative z-10 min-w-0 p-px',
        isDragging && 'opacity-40',
      )}
      style={style ?? place}
    >
      <button
        ref={setMoveRef}
        type="button"
        aria-label={`${spokenStart(block, time)}, ${daySpan(block.date, block.endDate)}, ${kindLabels[block.kind]}${block.completed ? ', done' : ''}${block.seriesId ? ', repeats' : ''}${recorded ? ', recorded session' : ''}${block.result?.state === 'worked' ? ', worked' : ''}`}
        aria-describedby={recorded ? undefined : instructions}
        {...(recorded ? {} : moveListeners)}
        onKeyDown={onKeyDown}
        onBlur={() => {
          if (!adjusted) return;
          setAdjusted(null);
          onCancel();
        }}
        onClick={(event) => {
          if (!adjusted) {
            onOpen(block, event.currentTarget);
            return;
          }
          setAdjusted(null);
          onCommit();
        }}
        className={cn(
          'flex w-full cursor-pointer overflow-hidden rounded-md px-1.5 text-left text-xs transition-[filter,opacity] hover:brightness-108',
          !recorded && 'touch-manipulation select-none',
          style ? 'h-full' : 'items-center py-0.5',
          style && (short ? 'items-center gap-2 leading-none' : 'flex-col'),
          block.kind === 'TASK' && 'pl-6',
          fillOf(block),
        )}
      >
        <span className="block max-w-full truncate font-medium">
          {block.seriesId && <RepeatIcon aria-hidden className="mr-1 inline size-3" />}
          {block.title}
        </span>
        {/* The space keeps the title and time apart in the text that the label is checked against. */}{' '}
        {(style ?? result) && (
          <span className={cn('block max-w-full truncate', !style && 'ml-2')}>
            {[result, style && time].filter(Boolean).join(' · ')}
          </span>
        )}
      </button>
      {block.kind === 'TASK' && (
        // Beside the block, not inside it: a button cannot hold another.
        <button
          type="button"
          aria-pressed={block.completed}
          aria-label={`Done: ${block.title}, ${dayFormat.format(block.date)}`}
          disabled={block.milestoneId === null}
          className={cn(
            'absolute top-0.5 left-1 flex size-5 cursor-pointer items-center before:absolute before:-inset-2 pointer-fine:before:hidden justify-center rounded-full hover:bg-black/15',
            block.result?.state === 'missed' ? 'text-muted-foreground' : 'text-neutral-950',
          )}
          onClick={() => {
            onToggle(block);
          }}
        >
          {block.completed ? (
            <CircleCheck aria-hidden className="size-3.5" />
          ) : (
            <Circle aria-hidden className="size-3.5" />
          )}
        </button>
      )}
      {style && !recorded && (
        // For the pointer only: Shift with the arrow keys does the same.
        <span
          ref={setResizeRef}
          aria-hidden
          data-testid="resize-handle"
          {...resizeListeners}
          className="absolute inset-x-1 bottom-0 h-2 cursor-ns-resize touch-none after:absolute after:bottom-1 after:left-1/2 after:h-[3px] after:w-7 after:-translate-x-1/2 after:rounded-full after:bg-black/35 pointer-coarse:h-4 pointer-fine:after:hidden"
        />
      )}
    </div>
  );
}
