'use client';

import type { TouchEvent } from 'react';
import { useSwipe } from '@/components/layout/use-swipe';
import { cn } from '@/components/ui/cn';
import { addDays, weekOf, type LocalDate } from '@/domain/schedule/calendar';
import { fullDayFormat } from './format';

const letters = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

type WeekStripProps = {
  selected: LocalDate;
  today: LocalDate;
  /** Whether something is on that day. */
  isBusy: (day: LocalDate) => boolean;
  onSelect: (day: LocalDate) => void;
};

/** The week around a day, to go to another with one tap. A swipe along it shows other weeks. */
export function WeekStrip({ selected, today, isBusy, onSelect }: Readonly<WeekStripProps>) {
  const swipe = useSwipe((direction) => {
    onSelect(addDays(selected, direction * -7));
  });
  // The calendar around it turns one day at a time.
  const own = (handle: (event: TouchEvent) => void) => (event: TouchEvent) => {
    event.stopPropagation();
    handle(event);
  };

  return (
    <div
      role="group"
      aria-label="Days of this week"
      className="grid shrink-0 touch-pan-y grid-cols-7 border-b px-1 py-1 select-none"
      onTouchStart={own(swipe.onTouchStart)}
      onTouchEnd={own(swipe.onTouchEnd)}
      onTouchCancel={swipe.onTouchCancel}
    >
      {weekOf(selected).map((day, index) => (
        <button
          key={day}
          type="button"
          aria-label={fullDayFormat.format(day)}
          aria-pressed={day === selected}
          aria-current={day === today ? 'date' : undefined}
          className="group/day flex h-13 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg"
          onClick={() => {
            onSelect(day);
          }}
        >
          <span aria-hidden className="text-[0.6875rem] text-muted-foreground">
            {letters[index]}
          </span>
          <span
            className={cn(
              'relative flex size-8 items-center justify-center rounded-full text-sm font-medium tabular-nums transition-colors group-active/day:bg-muted',
              day === today && 'text-highlight',
              day === selected && 'bg-foreground text-background',
              day === selected && day === today && 'bg-primary text-primary-foreground',
            )}
          >
            {Number(day.slice(8))}
            {isBusy(day) && day !== selected && (
              <span
                aria-hidden
                className="absolute bottom-0.5 size-1 rounded-full bg-muted-foreground"
              />
            )}
          </span>
        </button>
      ))}
    </div>
  );
}
