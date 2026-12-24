'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { addMonths, monthGrid, type LocalDate } from '@/domain/schedule/calendar';
import { fullDayFormat, monthFormat } from './format';

const weekdays = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

type MiniMonthProps = {
  today: LocalDate;
  selected: LocalDate;
  onSelect: (date: LocalDate) => void;
};

/** A small month for jumping to a date. Give it a key so it follows the selected month. */
export function MiniMonth({ today, selected, onSelect }: Readonly<MiniMonthProps>) {
  // The month being looked through, which need not be the selected one.
  const [month, setMonth] = useState(selected);

  return (
    <div role="group" aria-label="Pick a date" className="flex flex-col gap-1">
      <div className="flex items-center justify-between">
        <p aria-live="polite" className="text-sm font-semibold">
          {monthFormat.format(month)}
        </p>
        <div className="flex">
          {([-1, 1] as const).map((by) => (
            <Button
              key={by}
              variant="ghost"
              size="icon"
              className="size-7 pointer-coarse:size-10"
              aria-label={by === -1 ? 'Show the month before' : 'Show the month after'}
              onClick={() => {
                setMonth(addMonths(month, by));
              }}
            >
              {by === -1 ? <ChevronLeft aria-hidden /> : <ChevronRight aria-hidden />}
            </Button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-7 justify-items-center text-xs">
        {weekdays.map((day, index) => (
          <span key={index} aria-hidden className="py-1 text-muted-foreground">
            {day}
          </span>
        ))}
        {monthGrid(month).map((day) => (
          <button
            key={day}
            type="button"
            aria-label={`Go to ${fullDayFormat.format(day)}`}
            aria-current={day === today ? 'date' : undefined}
            aria-pressed={day === selected}
            data-dismiss
            className={cn(
              'size-7 cursor-pointer rounded-full pointer-coarse:h-9 pointer-coarse:w-full pointer-coarse:max-w-9 lg:pointer-coarse:h-8 pointer-coarse:text-sm tabular-nums transition-colors hover:bg-muted',
              day.slice(0, 7) !== month.slice(0, 7) && 'text-muted-foreground',
              day === selected && 'bg-muted font-semibold ring-1 ring-input',
              day === today &&
                'bg-primary font-semibold text-primary-foreground hover:bg-primary/90',
            )}
            onClick={() => {
              onSelect(day);
            }}
          >
            {Number(day.slice(8))}
          </button>
        ))}
      </div>
    </div>
  );
}
