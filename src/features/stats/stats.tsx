'use client';

import { useState, type ReactNode } from 'react';
import { segmentedGroup, segmentedItem } from '@/components/layout/segmented';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/components/ui/cn';
import type { Session } from '@/contracts/sessions';
import { toLocalDate, weekOf, type LocalDate } from '@/domain/schedule/calendar';
import { outcomeOf, plannedMinutes } from '@/domain/schedule/outcome';
import { isFinished, isLive } from '@/domain/sessions/session';
import {
  barsOf,
  bestDay,
  bestWeek,
  frames,
  isWithin,
  longestStreak,
  rangeOf,
  totalBy,
  type Frame,
} from '@/domain/sessions/stats';
import { currentStreak } from '@/domain/sessions/streak';
import { activeMs, formatDuration } from '@/domain/sessions/time';
import { goalColorClasses } from '../goals/colors';
import { ErrorMessage } from '../goals/controls';
import { useBlocks } from '../schedule/api';
import { formatMinutes } from '../schedule/outcomes';
import { useNow } from '../schedule/use-now';
import { segmentsOf } from '../sessions/api';
import { SessionDialog } from '../sessions/session-dialog';
import { useFootage } from '../timelapse/api';
import { formatBytes } from '../timelapse/format';
import { FocusCalendar } from './focus-calendar';
import { FocusGraph } from './focus-graph';
import type { Entry, Stats, StatsView } from './use-stats';

type StatsPageProps = {
  stats: Stats;
  view: StatsView;
  onView: (changes: Partial<StatsView>) => void;
};

const days = (count: number) => `${String(count)} ${count === 1 ? 'day' : 'days'}`;

/** What to call the time shown: the one with today in it, or another. */
const when: Record<Frame, [current: string, past: string]> = {
  Day: ['today', 'that day'],
  Week: ['this week', 'that week'],
  Month: ['this month', 'that month'],
  'All time': ['in total', 'in total'],
};

/** Focus around a calendar. The day picked on it is what the rest of the page is about. */
export function StatsPage({ stats, view, onView }: Readonly<StatsPageProps>) {
  const { sessions, entries, style, today, now } = stats;
  const [viewing, setViewing] = useState<string | null>(null);

  if (stats.isPending || today === null) {
    return (
      <p role="status" className="m-auto text-sm text-muted-foreground">
        Loading stats…
      </p>
    );
  }
  const { frame } = view;
  const date = view.date ?? today;
  const month = view.month ?? date;
  /** Shows another stretch of time, and the month it is in. */
  const look = (changes: { frame?: Frame; date?: LocalDate | null }) => {
    onView({ month: null, ...changes });
  };

  const perDay = totalBy(entries, (entry) => entry.date);
  const worked = new Set(perDay.keys());
  const first = [...worked].reduce((least, day) => (day < least ? day : least), today);
  const range = rangeOf(frame, date, first, today);
  const isCurrent = isWithin(today, range);
  const shown = entries.filter((entry) => isWithin(entry.date, range));
  const total = shown.reduce((sum, { ms }) => sum + ms, 0);
  const daysShown = new Set(shown.map((entry) => entry.date)).size;
  const average = daysShown > 0 ? total / daysShown : 0;
  const ids = new Set(shown.map(({ session }) => session.id));
  const finished = sessions.filter((one) => ids.has(one.id) && isFinished(one.status));
  const bars = barsOf(frame, range);
  const unit = bars[0]?.unit ?? 'day';

  return (
    <>
      <ErrorMessage error={stats.error} />
      <div className="relative flex flex-wrap items-center justify-center gap-2">
        <div role="group" aria-label="Time shown" className={segmentedGroup}>
          {frames.map((one) => (
            <Button
              key={one}
              variant="ghost"
              size="sm"
              aria-pressed={frame === one}
              className={segmentedItem(frame === one)}
              onClick={() => {
                // A month being looked through is the one that is meant.
                look({ frame: one, ...(one === 'Month' && view.month && { date: view.month }) });
              }}
            >
              {one}
            </Button>
          ))}
        </div>
        {!isCurrent && (
          <Button
            variant="ghost"
            size="sm"
            className="text-highlight sm:absolute sm:right-0"
            onClick={() => {
              look({ date: null });
            }}
          >
            Back to today
          </Button>
        )}
      </div>

      <Card className="grid gap-x-10 gap-y-8 p-4 sm:p-5 md:grid-cols-2 xl:grid-cols-[13rem_minmax(0,1fr)_14rem] xl:items-center xl:p-7">
        <div className="mx-auto w-full max-w-xl md:col-span-2 xl:order-2 xl:col-span-1">
          <FocusCalendar
            today={today}
            month={month}
            totals={perDay}
            chosen={frame === 'Day' || frame === 'Week' ? range : null}
            onMonth={(next) => {
              // The month is the time shown, so the rest of the page goes along.
              if (frame === 'Month') look({ date: isWithin(today, monthOf(next)) ? null : next });
              else onView({ month: next });
            }}
            onSelect={(day) => {
              look({ frame: 'Day', date: day === today ? null : day });
            }}
          />
        </div>

        <section aria-label="Summary" className="flex flex-col gap-5 xl:order-1">
          <p>
            <span className="block text-5xl font-semibold tracking-[-0.04em] whitespace-nowrap sm:text-6xl xl:text-5xl">
              {formatDuration(total)}
            </span>
            <span className="text-sm text-muted-foreground">
              focused {when[frame][isCurrent ? 0 : 1]}
            </span>
          </p>
          <dl className="flex flex-col divide-y border-t text-sm">
            {[
              { name: 'Completed sessions', value: String(finished.length) },
              ...(frame === 'Day'
                ? []
                : [{ name: 'Daily average', value: formatDuration(average) }]),
              { name: 'Current streak', value: days(currentStreak(worked, today)) },
            ].map(({ name, value }) => (
              <div key={name} className="flex items-baseline justify-between gap-3 py-2.5">
                <dt className="text-muted-foreground">{name}</dt>
                <dd className="font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <SplitPanel entries={shown} total={total} style={style} />
      </Card>

      {/* Side by side where both have room. */}
      <div className="grid items-stretch gap-3 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Section title={`Focus by ${unit}`}>
          <FocusGraph
            // Starts over at the first bar.
            key={`${frame}:${range.from}`}
            label="Focused time"
            bars={bars}
            entries={shown}
            style={style}
            average={(frame === 'Week' || frame === 'Month') && daysShown > 1 ? average : null}
            onOpen={
              unit === 'day'
                ? (bar) => {
                    look({ frame: 'Day', date: bar.date });
                  }
                : unit === 'month'
                  ? (bar) => {
                      look({ frame: 'Month', date: bar.date });
                    }
                  : undefined
            }
          />
          {frame === 'Week' && !stats.filtered && (
            <WeekPlan date={range.from} sessions={sessions} />
          )}
        </Section>

        <Section title="Personal bests">
          <Bests stats={stats} streak={longestStreak(worked)} onLook={look} onOpen={setViewing} />
        </Section>
      </div>
      <FootageNote />

      <SessionDialog
        session={sessions.find((session) => session.id === viewing) ?? null}
        now={now}
        onClose={() => {
          setViewing(null);
        }}
      />
    </>
  );
}

const monthOf = (date: LocalDate) => rangeOf('Month', date, date, date);

function Section({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <Card className="flex min-w-0 flex-col gap-4 xl:px-7">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </Card>
  );
}

/** What a week held, and how many of its blocks went by without a session. */
function WeekPlan({ date, sessions }: Readonly<{ date: LocalDate; sessions: readonly Session[] }>) {
  const now = useNow();
  const { blocks, isPending } = useBlocks(date);
  if (!now || isPending) return null;
  const week = weekOf(date);
  const own = blocks.filter((block) => week.includes(block.date));
  if (own.length === 0) return null;
  const localNow = { date: toLocalDate(now), minute: now.getHours() * 60 + now.getMinutes() };
  const missed = own.filter((block) => {
    const work = sessions
      .filter((session) => session.timeBlockId === block.id)
      .map((session) => ({ live: isLive(session.status), ms: 0 }));
    return outcomeOf(block, work, localNow).state === 'missed';
  }).length;
  return (
    <p className="border-t pt-3 text-sm text-muted-foreground">
      <span className="font-semibold text-foreground">{formatMinutes(plannedMinutes(own))}</span>{' '}
      planned,{' '}
      <span className="font-semibold text-foreground">
        {missed} {missed === 1 ? 'block' : 'blocks'}
      </span>{' '}
      missed
    </p>
  );
}

const splits = ['Tags', 'Goals'] as const;

/** Where the time shown went, by tag or by goal. */
function SplitPanel({
  entries,
  total,
  style,
}: Readonly<{ entries: readonly Entry[]; total: number; style: Stats['style'] }>) {
  const [by, setBy] = useState<(typeof splits)[number]>('Tags');
  const parts: Part[] =
    by === 'Tags'
      ? [...totalBy(entries, ({ session }) => session.tag)].map(([tag, ms]) => {
          const { name, color } = style(tag);
          return { key: name, name, ms, fill: { style: { background: color } } };
        })
      : [...Map.groupBy(entries, ({ session }) => session.goalId)].map(([goalId, work]) => {
          const { goalTitle, goalColor } = work[0]?.session ?? {};
          return {
            key: goalId ?? 'none',
            name: goalTitle ?? 'No goal',
            ms: work.reduce((sum, { ms }) => sum + ms, 0),
            fill: { className: goalColor ? goalColorClasses[goalColor] : 'bg-(--series-other)' },
          };
        });

  return (
    <section aria-label="Where the time went" className="flex min-w-0 flex-col gap-4 xl:order-3">
      <div role="group" aria-label="Split by" className="flex gap-4 border-b">
        {splits.map((one) => (
          <button
            key={one}
            type="button"
            aria-pressed={by === one}
            className={cn(
              '-mb-px cursor-pointer border-b-2 border-transparent pb-2 text-sm font-medium text-muted-foreground transition-colors pointer-coarse:min-h-11 pointer-coarse:min-w-11 hover:text-foreground',
              by === one && 'border-highlight text-foreground',
            )}
            onClick={() => {
              setBy(one);
            }}
          >
            {one}
          </button>
        ))}
      </div>
      <Split label={`Time by ${by === 'Tags' ? 'tag' : 'goal'}`} total={total} parts={parts} />
    </section>
  );
}

type Part = {
  key: string;
  name: string;
  ms: number;
  fill: { className?: string; style?: { background: string } };
};

/** Shares of the time shown, the largest first. */
function Split({ label, total, parts }: Readonly<{ label: string; total: number; parts: Part[] }>) {
  if (total === 0) return <p className="text-sm text-muted-foreground">No focus here yet.</p>;
  return (
    <ul aria-label={label} className="flex flex-col gap-3.5">
      {parts
        .toSorted((a, b) => b.ms - a.ms)
        .map(({ key, name, ms, fill }) => (
          <li key={key} className="flex flex-col gap-1 text-sm">
            <span className="flex justify-between gap-2">
              <span className="min-w-0 wrap-anywhere">{name}</span>
              <span className="shrink-0 text-muted-foreground tabular-nums">
                {formatDuration(ms)} · {Math.round((ms / total) * 100)}%
              </span>
            </span>
            <span aria-hidden className="h-2 rounded-full bg-muted">
              <span
                className={cn(
                  'block h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none',
                  fill.className,
                )}
                style={{ ...fill.style, width: `${String((ms / total) * 100)}%` }}
              />
            </span>
          </li>
        ))}
    </ul>
  );
}

/** Records over all time, whatever stretch is shown. Most lead to where they were set. */
function Bests({
  stats: { sessions, entries, now },
  streak,
  onLook,
  onOpen,
}: Readonly<{
  stats: Stats;
  streak: number;
  onLook: (changes: { frame: Frame; date: LocalDate }) => void;
  onOpen: (sessionId: string) => void;
}>) {
  const longest = sessions
    .filter((session) => isFinished(session.status))
    .map((session) => ({ session, ms: activeMs(segmentsOf(session), now) }))
    .reduce<{ session: Session; ms: number } | null>(
      (best, one) => (!best || one.ms > best.ms ? one : best),
      null,
    );
  const day = bestDay(entries);
  const week = bestWeek(entries);
  if (!longest || !day || !week) {
    return <p className="text-sm text-muted-foreground">Finish a session to set your first.</p>;
  }
  const records = [
    {
      name: 'Longest session',
      value: formatDuration(longest.ms),
      onSelect: () => {
        onOpen(longest.session.id);
      },
    },
    {
      name: 'Best day',
      value: formatDuration(day.ms),
      onSelect: () => {
        onLook({ frame: 'Day', date: day.date });
      },
    },
    {
      name: 'Best week',
      value: formatDuration(week.ms),
      onSelect: () => {
        onLook({ frame: 'Week', date: week.date });
      },
    },
    { name: 'Longest streak', value: days(streak), onSelect: null },
  ];
  return (
    <ul
      aria-label="Personal bests"
      className="-mx-3 grid grid-cols-2 gap-1 md:grid-cols-4 xl:flex-1 xl:grid-cols-2 xl:content-around"
    >
      {records.map(({ name, value, onSelect }) => {
        const words = (
          <>
            <span className="text-sm text-muted-foreground">{name}</span>
            <span className="text-2xl font-semibold tracking-tight tabular-nums">{value}</span>
          </>
        );
        return (
          <li key={name}>
            {onSelect ? (
              <button
                type="button"
                className="flex w-full cursor-pointer flex-col rounded-lg px-3 py-2 text-left transition-colors hover:bg-muted"
                onClick={onSelect}
              >
                {words}
              </button>
            ) : (
              <p className="flex flex-col px-3 py-2">{words}</p>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** What the footage kept in this browser adds up to, in one quiet line. */
function FootageNote() {
  const { data, error } = useFootage();
  const clips = data?.renders ?? [];
  const frameCount = (data?.captures ?? []).reduce((sum, one) => sum + one.frameCount, 0);
  if (error) return <ErrorMessage error={error} />;
  if (clips.length === 0 && frameCount === 0) return null;
  return (
    <p className="px-1 text-center text-xs text-muted-foreground">
      {clips.length} {clips.length === 1 ? 'timelapse' : 'timelapses'} in this browser,{' '}
      {formatBytes(clips.reduce((sum, one) => sum + one.video.size, 0))}, and{' '}
      {frameCount.toLocaleString('en-GB')} raw frames
    </p>
  );
}
