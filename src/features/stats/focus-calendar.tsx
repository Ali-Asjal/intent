'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { addMonths, monthGrid, type LocalDate } from '@/domain/schedule/calendar';
import { isWithin, type Range } from '@/domain/sessions/stats';
import { formatDuration } from '@/domain/sessions/time';
import { dayFormat, fullDayFormat, monthFormat } from '../schedule/format';

type FocusCalendarProps = {
  today: LocalDate;
  /** Any day of the month to show. */
  month: LocalDate;
  /** Focused time on each day that has any. */
  totals: ReadonlyMap<LocalDate, number>;
  /** The days the page is about, when they are fewer than the month. */
  chosen: Range | null;
  onMonth: (month: LocalDate) => void;
  onSelect: (date: LocalDate) => void;
};

const hour = 3_600_000;
// Written out in full so Tailwind can find them.
const shades = [
  { most: hour, className: 'bg-[color-mix(in_oklab,var(--primary)_28%,var(--raised))]' },
  { most: 3 * hour, className: 'bg-[color-mix(in_oklab,var(--primary)_50%,var(--raised))]' },
  { most: Infinity, className: 'bg-primary text-primary-foreground' },
];
const shadeOf = (ms: number) => shades.find((shade) => ms < shade.most)?.className;

/** A month to look back on: the more focus a day had, the stronger its colour. */
export function FocusCalendar({
  today,
  month,
  totals,
  chosen,
  onMonth,
  onSelect,
}: Readonly<FocusCalendarProps>) {
  const [pointed, setPointed] = useState<LocalDate | null>(null);
  const inMonth = (date: LocalDate) => date.slice(0, 7) === month.slice(0, 7);
  const worked = [...totals].filter(([date]) => inMonth(date));
  const isLast = month.slice(0, 7) >= today.slice(0, 7);

  const turn = (by: -1 | 1) => (
    <Button
      variant="ghost"
      size="icon"
      className={cn(by === 1 && isLast && 'cursor-default opacity-30 hover:bg-transparent')}
      aria-label={by === -1 ? 'Show the month before' : 'Show the month after'}
      // Not `disabled`, which would drop the focus on reaching this month.
      aria-disabled={by === 1 && isLast}
      onClick={() => {
        if (by === -1 || !isLast) onMonth(addMonths(`${month.slice(0, 7)}-01`, by));
      }}
    >
      {by === -1 ? <ChevronLeft aria-hidden /> : <ChevronRight aria-hidden />}
    </Button>
  );

  return (
    <div role="group" aria-label="Days with focus" className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        {turn(-1)}
        <h2 aria-live="polite" className="editorial text-3xl">
          {monthFormat.format(month)}
        </h2>
        {turn(1)}
      </div>
      <div className="grid grid-cols-7 gap-1.5 text-center sm:gap-2">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => (
          <span key={day} aria-hidden className="pb-1 text-xs text-muted-foreground">
            {day}
          </span>
        ))}
        {monthGrid(month).map((day) => {
          if (!inMonth(day)) return <span key={day} />;
          const ms = totals.get(day) ?? 0;
          const isChosen = chosen !== null && isWithin(day, chosen);
          const point = () => {
            setPointed(day);
          };
          const leave = () => {
            setPointed(null);
          };
          return (
            <button
              key={day}
              type="button"
              disabled={day > today}
              aria-label={`${fullDayFormat.format(day)}: ${ms > 0 ? `${formatDuration(ms)} focused` : 'no focus'}`}
              aria-current={day === today ? 'date' : undefined}
              aria-pressed={isChosen}
              className={cn(
                'flex h-11 cursor-pointer items-center justify-center rounded-lg bg-muted/50 text-sm tabular-nums transition-[box-shadow,background-color] hover:ring-2 hover:ring-input motion-reduce:transition-none sm:h-14 disabled:cursor-default disabled:bg-transparent disabled:text-muted-foreground disabled:opacity-60 disabled:hover:ring-0',
                ms > 0 && shadeOf(ms),
                ms > 0 && 'font-semibold',
                isChosen && day <= today && 'ring-2 ring-foreground/70 hover:ring-foreground',
                day === today && 'font-bold underline decoration-2 underline-offset-4',
              )}
              onPointerEnter={point}
              onPointerLeave={leave}
              onFocus={point}
              onBlur={leave}
              onClick={() => {
                onSelect(day);
              }}
            >
              {Number(day.slice(8))}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        {/* Says more about the day being pointed at, which its name says to a screen reader. */}
        <p aria-hidden={pointed !== null}>
          {pointed
            ? `${dayFormat.format(pointed)}: ${formatDuration(totals.get(pointed) ?? 0)}`
            : worked.length === 0
              ? 'No focus this month'
              : `${String(worked.length)} ${worked.length === 1 ? 'day' : 'days'} of focus`}
        </p>
        <p className="flex items-center gap-1">
          <span className="pr-0.5">Under 1h</span>
          {shades.map((shade) => (
            <span
              key={shade.most}
              aria-hidden
              className={cn('size-3 rounded-sm', shade.className)}
            />
          ))}
          <span className="pl-0.5">3h or more</span>
        </p>
      </div>
    </div>
  );
}
