'use client';

import { useDraggable } from '@dnd-kit/core';
import { Circle, CircleCheck } from 'lucide-react';
import { Fragment } from 'react';
import { cn } from '@/components/ui/cn';
import type { Block } from '@/contracts/blocks';
import type { LocalDate } from '@/domain/schedule/calendar';
import { coversDay, layoutSpans, type Segment } from '@/domain/schedule/spans';
import { useTimeFormat } from '../settings/use-clock';
import { fillOf, kindLabels, spokenStart, type CalendarBlock } from './block-style';
import { dayFormat, daySpan, fullDayFormat } from './format';
import type { GridElements } from './grid-elements';
import { keyOf } from './requests';
import type { Preview, Slot } from './time-grid';
import { useDaySelection } from './use-day-selection';

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** Lines of blocks in a week before the rest are counted. */
const lines = 3;
// The date, the lines, then what is left over, which also holds "more".
const rows = `2rem repeat(${String(lines)}, 1.25rem) minmax(min-content, 1fr)`;

type MonthViewProps = {
  days: LocalDate[];
  month: LocalDate;
  today: LocalDate;
  blocks: CalendarBlock[];
  preview: Preview | null;
  elements: GridElements;
  busy: boolean;
  onOpen: (block: Block, element: HTMLElement) => void;
  onCreate: (slot: Slot) => void;
  onShowDay: (date: LocalDate) => void;
};

export function MonthView({
  days,
  month,
  today,
  blocks,
  preview,
  elements,
  busy,
  onOpen,
  onCreate,
  onShowDay,
}: Readonly<MonthViewProps>) {
  const create = (first: LocalDate, last: LocalDate) => {
    onCreate({
      date: first,
      endDate: last > first ? last : null,
      startMinute: null,
      durationMin: null,
    });
  };
  const { selected, setSurface, cellProps } = useDaySelection(elements.cells, busy, create);
  const weeks = Array.from({ length: days.length / 7 }, (_, index) =>
    days.slice(index * 7, index * 7 + 7),
  );
  const marked = (day: LocalDate) =>
    selected
      ? day >= selected[0] && day <= selected[1]
      : preview !== null && coversDay(preview, day);

  return (
    <div
      ref={setSurface}
      className="@container min-h-0 flex-1 touch-pan-y overflow-auto overscroll-contain rounded-t-xl select-none [-webkit-touch-callout:none]"
    >
      <div className="flex min-h-full flex-col lg:pb-32">
        <div aria-hidden className="grid grid-cols-7 border-b">
          {weekdays.map((day) => (
            <span key={day} className="py-2 text-center text-xs text-muted-foreground @xl:text-sm">
              {day}
            </span>
          ))}
        </div>
        {weeks.map((week) => {
          const bars = layoutSpans(blocks, week);
          return (
            <div
              key={week[0]}
              className="grid flex-1 grid-cols-7"
              style={{ gridTemplateRows: rows }}
            >
              {week.map((day, column) => {
                const hidden = bars.filter(
                  (bar) =>
                    bar.lane >= lines && column >= bar.start && column < bar.start + bar.length,
                ).length;
                return (
                  <Fragment key={day}>
                    <div
                      ref={(element) => {
                        elements.setCell(day, element);
                      }}
                      role="group"
                      aria-label={dayFormat.format(day)}
                      className={cn(
                        'relative flex min-w-0 justify-center border-b border-l pt-0.5',
                        marked(day) && 'bg-primary/15',
                      )}
                      style={{ gridColumn: column + 1, gridRow: '1 / -1' }}
                    >
                      {/* The empty part of the day, behind everything else in it. */}
                      <button
                        type="button"
                        aria-label={`Add a block on ${dayFormat.format(day)}`}
                        className="absolute inset-0 cursor-pointer -outline-offset-2"
                        {...cellProps(day)}
                      />
                      <button
                        type="button"
                        aria-label={`Show ${fullDayFormat.format(day)}`}
                        aria-current={day === today ? 'date' : undefined}
                        className={cn(
                          'relative flex size-7 cursor-pointer items-center justify-center rounded-full text-sm hover:bg-muted',
                          day.slice(0, 7) !== month.slice(0, 7) && 'text-muted-foreground',
                          day === today && 'bg-primary text-primary-foreground hover:bg-primary/90',
                        )}
                        onClick={() => {
                          onShowDay(day);
                        }}
                      >
                        {Number(day.slice(8))}
                      </button>
                    </div>
                    {/* Listed after the day they start on, so Tab moves through in order. */}
                    {bars
                      .filter((bar) => bar.start === column && bar.lane < lines)
                      .map((bar) => (
                        <Bar
                          key={keyOf(bar.item)}
                          bar={bar}
                          week={week[0] ?? day}
                          onOpen={onOpen}
                        />
                      ))}
                    {hidden > 0 && (
                      <button
                        type="button"
                        className="relative z-10 cursor-pointer self-start justify-self-start rounded px-1 text-xs font-medium whitespace-nowrap hover:bg-muted"
                        style={{ gridColumn: column + 1, gridRow: lines + 2 }}
                        onClick={() => {
                          onShowDay(day);
                        }}
                      >
                        +{hidden} more
                      </button>
                    )}
                  </Fragment>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Bar({
  bar: { item: block, start, length, lane, before, after },
  week,
  onOpen,
}: {
  bar: Segment<CalendarBlock>;
  week: LocalDate;
  onOpen: (block: Block, element: HTMLElement) => void;
}) {
  // A block running over two weeks has a bar in each.
  const { setNodeRef, listeners, isDragging } = useDraggable({
    id: `move:${keyOf(block)}:${week}`,
    data: { type: 'move', block },
    disabled: block.sessionId !== undefined,
  });
  const { formatTime, timeRange } = useTimeFormat();
  const Tick = block.completed ? CircleCheck : Circle;

  return (
    <button
      ref={setNodeRef}
      type="button"
      {...(block.sessionId === undefined ? listeners : {})}
      aria-label={`${spokenStart(block, timeRange(block.startMinute, block.durationMin))}, ${daySpan(block.date, block.endDate)}, ${kindLabels[block.kind]}${block.completed ? ', done' : ''}${block.seriesId ? ', repeats' : ''}${block.sessionId === undefined ? '' : ', recorded session'}${block.result?.state === 'worked' ? ', worked' : ''}`}
      className={cn(
        'relative z-10 mx-0.5 mb-px flex min-w-0 cursor-pointer touch-manipulation items-center gap-1 rounded px-1 text-left text-[0.6875rem] @xl:text-xs hover:brightness-110',
        before && 'ml-0 rounded-l-none',
        after && 'mr-0 rounded-r-none',
        fillOf(block),
        isDragging && 'opacity-40',
      )}
      style={{ gridColumn: `${String(start + 1)} / span ${String(length)}`, gridRow: lane + 2 }}
      onClick={(event) => {
        onOpen(block, event.currentTarget);
      }}
    >
      {block.kind === 'TASK' && <Tick aria-hidden className="size-3 shrink-0 @max-xl:hidden" />}
      <span className="truncate font-medium">{block.title}</span>
      {block.startMinute !== null && (
        <>
          {' '}
          {/* The title comes first where there isn't room for both. */}
          <span
            className={cn(
              'ml-auto shrink-0 @max-xl:hidden',
              block.result?.label && '@max-4xl:hidden',
            )}
          >
            {block.result?.label ?? formatTime(block.startMinute)}
          </span>
        </>
      )}
    </button>
  );
}
