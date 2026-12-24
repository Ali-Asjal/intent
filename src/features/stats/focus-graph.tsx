'use client';

import { useRef, useState, type KeyboardEvent } from 'react';
import { cn } from '@/components/ui/cn';
import { formatHour } from '@/domain/schedule/blocks';
import { axisTicks, barKeyOf, totalBy, type Bar } from '@/domain/sessions/stats';
import { formatDuration } from '@/domain/sessions/time';
import { dayFormat, monthFormat } from '../schedule/format';
import { useTimeFormat } from '../settings/use-clock';
import type { TagStyles } from './tags';
import type { Entry } from './use-stats';

type FocusGraphProps = {
  label: string;
  bars: readonly Bar[];
  entries: readonly Entry[];
  style: TagStyles;
  /** The usual day, drawn as a line. */
  average: number | null;
  /** Looks closer at a bar. Left out where there is nothing closer. */
  onOpen?: (bar: Bar) => void;
};

/** How far the side reaches when there is nothing to show. */
const emptyTop = 3_600_000;

const shortMonth = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' });
const shortDay = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' });

/** Focused time as bars, split by tag, with hours up the side. */
export function FocusGraph({
  label,
  bars,
  entries,
  style,
  average,
  onOpen,
}: Readonly<FocusGraphProps>) {
  const { clock } = useTimeFormat();
  const list = useRef<HTMLUListElement>(null);
  const [active, setActive] = useState<number | null>(null);
  // One bar at a time is in the tab order, and the arrow keys move along the rest.
  const [reached, setReached] = useState(0);

  const unit = bars[0]?.unit ?? 'day';
  const byBar = Map.groupBy(entries, (entry) => barKeyOf(entry, unit));
  const columns = bars.map((bar) => {
    const work = byBar.get(bar.key) ?? [];
    const parts = [...totalBy(work, ({ session }) => style(session.tag).name)]
      .map(([name, ms]) => ({ ...style(name), name, ms }))
      .sort((a, b) => a.order - b.order);
    const total = parts.reduce((sum, part) => sum + part.ms, 0);
    const hour = Number(bar.key);
    const name =
      unit === 'hour'
        ? `${formatHour(hour, clock)} – ${formatHour((hour + 1) % 24, clock)}`
        : unit === 'day'
          ? dayFormat.format(bar.date)
          : unit === 'month'
            ? monthFormat.format(bar.date)
            : bar.key;
    return { bar, parts, total, name };
  });
  const ticks = axisTicks(Math.max(0, ...columns.map((column) => column.total)) || emptyTop);
  const top = ticks.at(-1) ?? 1;
  const share = (ms: number) => `${String((ms / top) * 100)}%`;
  const shownNames = new Map(
    columns.flatMap(({ parts }) => parts.map((part) => [part.name, part] as const)),
  );

  /** What to write under a bar. Only some of many, so that they don't run together. */
  function mark(bar: Bar, index: number) {
    const date = new Date(`${bar.date}T00:00:00Z`);
    if (unit === 'hour') return index % 6 === 0 ? formatHour(index, clock) : '';
    if (unit === 'month') {
      return bars.length <= 12 || index % 3 === 0 ? shortMonth.format(date) : '';
    }
    if (unit === 'year') return bar.key;
    if (bars.length <= 7) return shortDay.format(date);
    return index % 7 === 0 ? String(index + 1) : '';
  }

  function onKeyDown(event: KeyboardEvent, index: number) {
    const last = bars.length - 1;
    const to: Partial<Record<string, number>> = {
      ArrowLeft: Math.max(0, index - 1),
      ArrowRight: Math.min(last, index + 1),
      Home: 0,
      End: last,
    };
    const next = to[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setReached(next);
    list.current?.querySelectorAll('button')[next]?.focus();
  }

  const shown = active === null ? undefined : columns[active];
  const across = active === null ? 0 : ((active + 0.5) / bars.length) * 100;

  return (
    <div className="flex flex-col gap-3">
      <div className="relative mt-2 mb-6 ml-11 h-52">
        {ticks.map((tick) => (
          <div
            key={tick}
            aria-hidden
            className="absolute inset-x-0 border-t"
            style={{ bottom: share(tick) }}
          >
            <span className="absolute top-0 right-full -translate-y-1/2 pr-2 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
              {tick === 0 ? '0' : formatDuration(tick)}
            </span>
          </div>
        ))}
        <ul ref={list} aria-label={label} className="absolute inset-0 flex">
          {columns.map(({ bar, parts, total, name }, index) => (
            <li key={bar.key} className="relative h-full min-w-0 flex-1">
              <button
                type="button"
                tabIndex={index === Math.min(reached, bars.length - 1) ? 0 : -1}
                aria-label={`${name}: ${formatDuration(total)}${parts
                  .map((part) => `, ${part.name} ${formatDuration(part.ms)}`)
                  .join('')}`}
                className={cn(
                  'flex size-full items-end justify-center rounded-sm transition-colors hover:bg-muted/60',
                  onOpen ? 'cursor-pointer' : 'cursor-default',
                )}
                onPointerEnter={() => {
                  setActive(index);
                }}
                onPointerLeave={(event) => {
                  // A finger lifts as soon as it taps, so then it stays until the next one.
                  if (event.pointerType !== 'touch') setActive(null);
                }}
                onFocus={() => {
                  setReached(index);
                  setActive(index);
                }}
                onBlur={() => {
                  setActive(null);
                }}
                onKeyDown={(event) => {
                  onKeyDown(event, index);
                }}
                onClick={() => onOpen?.(bar)}
              >
                <span
                  aria-hidden
                  className="flex min-h-1 w-3/5 max-w-6 origin-bottom animate-grow-up flex-col-reverse gap-0.5 empty:hidden"
                  style={{ height: share(total) }}
                >
                  {parts.map((part) => (
                    <span
                      key={part.name}
                      className="min-h-0.5 last:rounded-t"
                      style={{ flexGrow: part.ms, background: part.color }}
                    />
                  ))}
                </span>
              </button>
              <span
                aria-hidden
                className="absolute top-full left-1/2 -translate-x-1/2 pt-1.5 text-xs whitespace-nowrap text-muted-foreground"
              >
                {mark(bar, index)}
              </span>
            </li>
          ))}
        </ul>
        {average !== null && average > 0 && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 border-t-[1.5px] border-dashed border-muted-foreground"
            style={{ bottom: share(average) }}
          >
            <span className="absolute right-0 bottom-0.5 rounded bg-raised/85 px-1 text-xs text-muted-foreground tabular-nums">
              Average {formatDuration(average)}
            </span>
          </div>
        )}
        {shown && (
          <div
            aria-hidden
            className="pointer-events-none absolute z-10 mb-2 w-max max-w-64 rounded-lg border bg-raised px-3 py-2 text-xs shadow-float"
            style={{
              bottom: share(shown.total),
              left: `${String(across)}%`,
              // Leans inwards near the ends, so that it always fits.
              transform: `translateX(-${String(across)}%)`,
            }}
          >
            <p className="text-muted-foreground">{shown.name}</p>
            <p className="text-sm font-semibold">{formatDuration(shown.total)}</p>
            {shown.parts.length > 0 && (
              <ul className="mt-1 flex flex-col gap-0.5">
                {shown.parts.map((part) => (
                  <li key={part.name} className="flex items-center gap-2">
                    <span className="h-0.5 w-3 rounded" style={{ background: part.color }} />
                    <span className="font-medium">{formatDuration(part.ms)}</span>
                    <span className="truncate text-muted-foreground">{part.name}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
      {shownNames.size > 1 && (
        <ul aria-label="Colours" className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {[...shownNames.values()]
            .sort((a, b) => a.order - b.order)
            .map(({ name, color }) => (
              <li key={name} className="flex items-center gap-1.5 text-muted-foreground">
                <span aria-hidden className="size-2.5 rounded-sm" style={{ background: color }} />
                {name}
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}
