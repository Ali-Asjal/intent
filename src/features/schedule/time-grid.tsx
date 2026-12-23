'use client';

import { useDraggable } from '@dnd-kit/core';
import { Circle, CircleCheck, Plus, Repeat as RepeatIcon } from 'lucide-react';
import { useId, useLayoutEffect, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { cn } from '@/components/ui/cn';
import type { Block } from '@/contracts/blocks';
import { formatMinute } from '@/domain/schedule/blocks';
import { addDays, type LocalDate } from '@/domain/schedule/calendar';
import { defaultLength, placeAt, resizeTo, selectionBetween, step } from '@/domain/schedule/grid';
import { dayMinutes, layoutDay, shortestShown, type Timed } from '@/domain/schedule/layout';
import { coversDay, layoutSpans } from '@/domain/schedule/spans';
import { fillOf, kindLabels, type CalendarBlock } from './block-style';
import type { GridElements } from './grid-elements';
import { dayFormat, daySpan, timeRange } from './format';
import { keyOf } from './requests';
import { useDaySelection } from './use-day-selection';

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
export type Preview = Slot & { title: string };

type TimeGridProps = {
  days: LocalDate[];
  today: LocalDate;
  nowMinute: number;
  blocks: CalendarBlock[];
  preview: Preview | null;
  elements: GridElements;
  onOpen: (block: Block) => void;
  onCreate: (slot: Slot) => void;
  onShowDay: (date: LocalDate) => void;
  onToggle: (block: Block) => void;
  /** Keyboard moving and resizing: each call shows a new position. */
  onAdjust: (block: Block, slot: Slot) => void;
  onCommit: () => void;
  onCancel: () => void;
};

const minuteAt = (event: PointerEvent<HTMLElement>) => {
  const box = event.currentTarget.getBoundingClientRect();
  return ((event.clientY - box.top) / box.height) * dayMinutes;
};

export function TimeGrid(props: Readonly<TimeGridProps>) {
  const { days, today, nowMinute, blocks, preview, elements } = props;
  const instructions = useId();
  const columns = {
    gridTemplateColumns: `var(--hours) repeat(${String(days.length)}, minmax(0, 1fr))`,
  };

  // Opens near the current time, or at the start of a working day.
  const showsToday = days.includes(today);
  const firstDay = days[0];
  useLayoutEffect(() => {
    const minute = showsToday ? Math.max(0, nowMinute - 90) : 7 * 60;
    elements.scrollTo((minute / 60) * hourHeight);
    // Only when the days on screen change: the clock must not move the view while reading.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstDay, days.length]);

  return (
    <div
      ref={(element) => {
        elements.setScroller(element);
      }}
      className="min-h-0 flex-1 scroll-pt-28 scroll-pb-36 overflow-auto rounded-t-xl"
    >
      <p id={instructions} className="sr-only">
        Arrow keys move this block and Shift with up or down changes its length. Press Enter to save
        or Escape to cancel. Press Enter without moving it to edit it.
      </p>
      <div
        className={cn(
          'pb-36 [--hours:2.75rem] sm:[--hours:3.5rem]',
          days.length > 1 && 'min-w-[44rem]',
        )}
      >
        <div
          ref={(element) => {
            elements.setHeader(element);
          }}
          className="sticky top-0 z-20 grid border-b bg-card"
          style={columns}
        >
          <span />
          {days.map((day) => (
            <h2
              key={day}
              aria-current={day === today ? 'date' : undefined}
              className={cn(
                'border-l py-2 text-center text-sm font-medium',
                day === today ? 'text-primary' : 'text-muted-foreground',
              )}
            >
              <button
                type="button"
                className="cursor-pointer rounded-md px-2 hover:bg-muted"
                onClick={() => {
                  props.onShowDay(day);
                }}
              >
                {dayFormat.format(day)}
              </button>
            </h2>
          ))}
          <span className="self-center pr-2 text-right text-xs text-muted-foreground">All day</span>
          <AllDayRow instructions={instructions} {...props} />
        </div>

        <div className="grid" style={{ ...columns, height: 24 * hourHeight }}>
          <div aria-hidden className="relative">
            {hours.slice(1).map((hour) => (
              <span
                key={hour}
                className="absolute right-2 -translate-y-1/2 text-xs text-muted-foreground"
                style={{ top: hour * hourHeight }}
              >
                {formatMinute(hour * 60)}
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
  const selection = useDaySelection(props.elements.allDay, (first, last) => {
    props.onCreate({
      date: first,
      endDate: last > first ? last : null,
      startMinute: null,
      durationMin: null,
    });
  });
  const marked = (day: LocalDate) =>
    selection.selected
      ? day >= selection.selected[0] && day <= selection.selected[1]
      : planned !== null && coversDay(planned, day);

  return (
    <div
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
            className="flex flex-1 cursor-pointer items-end justify-center rounded-md text-muted-foreground opacity-0 hover:bg-muted hover:opacity-100 focus-visible:opacity-100"
            {...selection.cellProps(day)}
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
  // Where a drag across empty time began, and the range it covers so far.
  const [anchor, setAnchor] = useState<number | null>(null);
  const [selection, setSelection] = useState<Timed | null>(null);
  // The keyboard's equivalent: a range moved with the arrow keys.
  const [cursor, setCursor] = useState<Timed>({ startMinute: 9 * 60, durationMin: defaultLength });
  const [focused, setFocused] = useState(false);
  const shown = selection ?? (focused ? cursor : null);

  function clear() {
    setAnchor(null);
    setSelection(null);
  }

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
        data-surface
        role="application"
        tabIndex={0}
        aria-label={`Add a block on ${dayFormat.format(day)} at ${timeRange(cursor.startMinute, cursor.durationMin)}. Arrow keys choose the time, Shift with arrows the length, Enter adds it.`}
        className="absolute inset-0 -outline-offset-2"
        onFocus={(event) => {
          // A mouse press also focuses; the cursor is only for the keyboard.
          setFocused(event.currentTarget.matches(':focus-visible'));
        }}
        onBlur={() => {
          setFocused(false);
        }}
        onKeyDown={(event) => {
          setFocused(true);
          onKeyDown(event);
        }}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          const minute = minuteAt(event);
          setAnchor(minute);
          // Touch scrolls the grid instead, and a tap adds a block.
          if (event.pointerType !== 'touch') {
            event.currentTarget.setPointerCapture(event.pointerId);
          }
        }}
        onPointerMove={(event) => {
          if (anchor === null || event.pointerType === 'touch') return;
          const minute = minuteAt(event);
          if (Math.abs(minute - anchor) >= step / 2) setSelection(selectionBetween(anchor, minute));
        }}
        onPointerUp={() => {
          if (anchor === null) return;
          const start = Math.floor(anchor / 30) * 30;
          props.onCreate({ date: day, ...(selection ?? placeAt(start, defaultLength)) });
          clear();
        }}
        onPointerCancel={clear}
      />

      {layoutDay(timed).map(({ item, column, columns, span, endMinute }) => (
        <BlockCard
          key={keyOf(item.block)}
          block={item.block}
          instructions={instructions}
          days={days}
          {...props}
          style={{
            top: percent(item.startMinute),
            height: percent(endMinute - item.startMinute),
            left: percent((column / columns) * dayMinutes),
            width: percent((span / columns) * dayMinutes),
          }}
        />
      ))}

      {shown && <Ghost slot={shown} title={formatMinute(shown.startMinute)} />}
      {preview?.startMinute != null && preview.durationMin !== null && (
        <Ghost
          slot={{ startMinute: preview.startMinute, durationMin: preview.durationMin }}
          title={preview.title}
        />
      )}

      {day === today && (
        <div
          data-testid="now-line"
          className="pointer-events-none absolute inset-x-0 z-10 h-0.5 -translate-y-1/2 bg-rose-500"
          style={{ top: percent(nowMinute) }}
        >
          <span aria-hidden className="absolute -top-1 -left-1 size-2.5 rounded-full bg-rose-500" />
          <span className="sr-only">Current time {formatMinute(nowMinute)}</span>
        </div>
      )}
    </div>
  );
}

function Ghost({ slot, title }: { slot: Timed; title: string }) {
  return (
    <div
      aria-hidden
      data-testid="preview"
      className="pointer-events-none absolute inset-x-0.5 z-10 overflow-hidden rounded-md border-2 border-dashed border-primary bg-card/80 px-1.5 text-xs"
      style={{
        top: percent(slot.startMinute),
        height: percent(Math.max(slot.durationMin, shortestShown)),
      }}
    >
      <span className="block truncate font-medium">{title}</span>
      {timeRange(slot.startMinute, slot.durationMin)}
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
  const time = timeRange(block.startMinute, block.durationMin);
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
        aria-label={`${block.title}, ${time}, ${daySpan(block.date, block.endDate)}, ${kindLabels[block.kind]}${block.completed ? ', done' : ''}${block.seriesId ? ', repeats' : ''}${recorded ? ', recorded session' : ''}`}
        aria-describedby={recorded ? undefined : instructions}
        {...(recorded ? {} : moveListeners)}
        onKeyDown={onKeyDown}
        onBlur={() => {
          if (!adjusted) return;
          setAdjusted(null);
          onCancel();
        }}
        onClick={() => {
          if (!adjusted) {
            onOpen(block);
            return;
          }
          setAdjusted(null);
          onCommit();
        }}
        className={cn(
          'flex w-full cursor-pointer overflow-hidden rounded-md px-1.5 text-left text-xs shadow-sm hover:brightness-110',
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
        {style && <span className="block max-w-full truncate">{time}</span>}
      </button>
      {block.kind === 'TASK' && (
        // Beside the block, not inside it: a button cannot hold another.
        <button
          type="button"
          aria-pressed={block.completed}
          aria-label={`Done: ${block.title}, ${dayFormat.format(block.date)}`}
          className="absolute top-0.5 left-1 flex size-5 cursor-pointer items-center justify-center rounded-full text-neutral-950 hover:bg-black/15"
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
          className="absolute inset-x-1 bottom-0 h-2 cursor-ns-resize touch-none"
        />
      )}
    </div>
  );
}
