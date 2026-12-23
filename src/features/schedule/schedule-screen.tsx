'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { Canvas } from '@/components/layout/canvas';
import { segmentedGroup, segmentedItem } from '@/components/layout/segmented';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { addDays, weekOf, type LocalDate } from '@/domain/schedule/calendar';
import { CalendarSidebar } from './calendar-sidebar';
import { useToday } from './use-today';

type View = 'day' | 'week';

const views: { value: View; label: string; step: number }[] = [
  { value: 'day', label: 'Day', step: 1 },
  { value: 'week', label: 'Week', step: 7 },
];

// The dates carry no time zone, so format them in the zone they are parsed in.
function formatter(options: Intl.DateTimeFormatOptions) {
  const format = new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' });
  return {
    format: (date: LocalDate) => format.format(new Date(`${date}T00:00:00Z`)),
    range: (from: LocalDate, to: LocalDate) =>
      format.formatRange(new Date(`${from}T00:00:00Z`), new Date(`${to}T00:00:00Z`)),
  };
}

const dayFormat = formatter({ weekday: 'short', day: 'numeric', month: 'short' });
const rangeFormat = formatter({ day: 'numeric', month: 'short', year: 'numeric' });

export function ScheduleScreen() {
  const today = useToday();
  const [view, setView] = useState<View>('day');
  // `null` follows today, including past midnight.
  const [selected, setSelected] = useState<LocalDate | null>(null);

  const date = selected ?? today;
  const week = date ? weekOf(date) : [];
  const step = view === 'day' ? 1 : 7;
  const unit = view === 'day' ? 'day' : 'week';
  const showsToday = view === 'day' ? date === today : today !== null && week.includes(today);

  function move(days: number) {
    if (date) setSelected(addDays(date, days));
  }

  return (
    <AppShell
      workspace="calendar"
      toolbar={
        <>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Previous ${unit}`}
              onClick={() => {
                move(-step);
              }}
            >
              <ChevronLeft aria-hidden />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSelected(null);
              }}
            >
              Today
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Next ${unit}`}
              onClick={() => {
                move(step);
              }}
            >
              <ChevronRight aria-hidden />
            </Button>
          </div>

          {/* The Today button already says "Today", so the title shows only the date. */}
          <h1 aria-live="polite" className="text-base font-semibold sm:text-lg">
            <span className="sr-only">
              {view === 'day'
                ? showsToday
                  ? 'Today'
                  : 'Day'
                : showsToday
                  ? 'This week'
                  : 'Week'}{' '}
            </span>
            {date &&
              (view === 'day'
                ? dayFormat.format(date)
                : rangeFormat.range(week[0] ?? date, week[6] ?? date))}
          </h1>
        </>
      }
      actions={
        <div role="group" aria-label="View" className={segmentedGroup}>
          {views.map(({ value, label }) => (
            <Button
              key={value}
              variant="ghost"
              size="sm"
              aria-pressed={view === value}
              className={segmentedItem(view === value)}
              onClick={() => {
                setView(value);
              }}
            >
              {label}
            </Button>
          ))}
        </div>
      }
      sidebar={<CalendarSidebar />}
    >
      {view === 'day' ? (
        <Canvas className="items-center justify-center pt-28">
          <EmptyState>Nothing planned yet.</EmptyState>
        </Canvas>
      ) : (
        <Canvas className="@container pb-0">
          <ol className="grid flex-1 divide-y @2xl:grid-cols-7 @2xl:divide-x @2xl:divide-y-0">
            {week.map((day) => (
              <li
                key={day}
                aria-current={day === today ? 'date' : undefined}
                className="flex min-h-20 flex-col gap-2 p-2 last:pb-28 @2xl:last:pb-2"
              >
                <h2
                  className={cn(
                    'text-sm font-medium',
                    day === today ? 'text-primary' : 'text-muted-foreground',
                  )}
                >
                  {dayFormat.format(day)}
                </h2>
              </li>
            ))}
          </ol>
        </Canvas>
      )}
    </AppShell>
  );
}

function EmptyState({ children }: Readonly<{ children: string }>) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}
