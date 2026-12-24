'use client';

import { Play } from 'lucide-react';
import { useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { Canvas } from '@/components/layout/canvas';
import { FilterList } from '@/components/layout/filter-list';
import { SidebarSection } from '@/components/layout/sidebar-section';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { outcomeOf, plannedMinutes } from '@/domain/schedule/outcome';
import { daysWorked, recordedSpans } from '@/domain/sessions/recorded';
import { clockAt } from '@/domain/sessions/time-zone';
import { useBlocks } from '../schedule/api';
import { dayFormat } from '../schedule/format';
import { formatMinutes } from '../schedule/outcomes';
import { useNow } from '../schedule/use-now';
import { StartDialog } from './start-dialog';
import { cn } from '@/components/ui/cn';
import type { Session } from '@/contracts/sessions';
import { addDays, toLocalDate, weekOf } from '@/domain/schedule/calendar';
import { isFinished, isLive } from '@/domain/sessions/session';
import { currentStreak } from '@/domain/sessions/streak';
import { timeByGoal } from '@/domain/sessions/summary';
import { activeMs, activeMsBetween, formatDuration } from '@/domain/sessions/time';
import { goalColorClasses } from '../goals/colors';
import { useTimeFormat } from '../settings/use-clock';
import { segmentsOf, useSessions, useTodayStart } from './api';
import { SessionDialog } from './session-dialog';

const periods = ['Today', 'This week', 'This month', 'All time'] as const;
type Period = (typeof periods)[number];

/** Local midnight at the start of the period, or `undefined` for all time. */
function periodStart(period: Period, today: Date): Date | undefined {
  if (period === 'All time') return undefined;
  if (period === 'Today') return today;
  const date = toLocalDate(today);
  const first = period === 'This week' ? (weekOf(date)[0] ?? date) : `${date.slice(0, 7)}-01`;
  return new Date(`${first}T00:00:00`);
}

/** Totals for the sessions that fall in a period, counting only the time inside it. */
function summarise(sessions: Session[], from: Date | undefined, now: number) {
  const timed = sessions.map((session) => ({
    goalId: session.goalId,
    ms: activeMsBetween(segmentsOf(session), from?.getTime() ?? -Infinity, Infinity, now),
  }));
  const goals = new Map(sessions.map((session) => [session.goalId, session]));
  return {
    total: timed.reduce((sum, { ms }) => sum + ms, 0),
    count: sessions.filter((session) => isFinished(session.status)).length,
    byGoal: timeByGoal(timed).map(({ goalId, ms }) => ({
      key: goalId ?? 'none',
      title: goals.get(goalId)?.goalTitle ?? 'No goal',
      color: goals.get(goalId)?.goalColor ?? null,
      ms,
    })),
  };
}

export function SessionsScreen() {
  const [period, setPeriod] = useState<Period>('This week');
  const today = useTodayStart();
  const from = today ? periodStart(period, today) : undefined;
  // All of them at once: the streak looks back further than any period.
  const sessions = useSessions(today ? undefined : null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const plan = useWeekPlan(sessions.data?.sessions);
  // Totals are as of when the list arrived. The dock shows the running timer.
  const now = sessions.dataUpdatedAt + (sessions.data?.offset ?? 0);
  const all = sessions.data?.sessions ?? [];
  const since = (start: Date | undefined) =>
    all.filter(
      (session) => !start || !session.endedAt || Date.parse(session.endedAt) >= start.getTime(),
    );
  const list = since(from);
  const finished = list.filter((session) => isFinished(session.status));
  const summary = summarise(list, from, now);
  const weekStart = today ? periodStart('This week', today) : undefined;
  const thisWeek = summarise(since(weekStart), weekStart, now);
  const { days, streak } = activity(all, today, now);
  const worked = days.filter((day) => day.ms > 0).length;
  const most = Math.max(1, ...days.map((day) => day.ms));
  const empty = period === 'All time' ? 'yet' : period.toLowerCase();

  return (
    <AppShell
      workspace="sessions"
      toolbar={<h1 className="text-base font-semibold">Sessions</h1>}
      sidebar={
        <>
          <SidebarSection title="Filters">
            <FilterList options={periods} selected={period} onSelect={setPeriod} />
          </SidebarSection>
          <SidebarSection title="This week">
            <dl className="grid grid-cols-[1fr_auto] gap-y-1 text-sm">
              <dt className="text-muted-foreground">Focused</dt>
              <dd>{formatDuration(thisWeek.total)}</dd>
              {plan && (
                <>
                  <dt className="text-muted-foreground">Planned</dt>
                  <dd>{formatMinutes(plan.minutes)}</dd>
                  <dt className="text-muted-foreground">Missed</dt>
                  <dd>
                    {plan.missed} {plan.missed === 1 ? 'block' : 'blocks'}
                  </dd>
                </>
              )}
              <dt className="text-muted-foreground">Sessions</dt>
              <dd>{thisWeek.count}</dd>
              <dt className="text-muted-foreground">Daily average</dt>
              <dd>{formatDuration(worked ? thisWeek.total / worked : 0)}</dd>
              <dt className="text-muted-foreground">Streak</dt>
              <dd>
                {streak} {streak === 1 ? 'day' : 'days'}
              </dd>
            </dl>
          </SidebarSection>
        </>
      }
    >
      <Canvas className="gap-3 px-3 pt-3 lg:grid lg:grid-cols-[2fr_1fr] lg:items-start">
        <Card className="flex min-h-64 flex-col gap-3">
          <h2 className="text-lg font-semibold">History</h2>
          {sessions.error && (
            <p role="alert" className="text-sm">
              {sessions.error.message}
            </p>
          )}
          {sessions.isPending && (
            <p role="status" className="m-auto text-sm text-muted-foreground">
              Loading sessions…
            </p>
          )}
          {sessions.data && finished.length === 0 && (
            <div className="m-auto flex flex-col items-center gap-3 text-center">
              <p className="text-sm text-muted-foreground">No completed sessions {empty}.</p>
              {!all.some((session) => isLive(session.status)) && (
                <Button
                  onClick={() => {
                    setStarting(true);
                  }}
                >
                  <Play aria-hidden />
                  Start one now
                </Button>
              )}
            </div>
          )}
          <ul aria-label="Completed sessions" className="flex flex-col gap-4">
            {byDay(finished).map(([date, sessionsThen]) => (
              <li key={date}>
                <h3 className="flex justify-between gap-2 border-b pb-1 font-sans text-sm font-medium">
                  {dayFormat.format(date)}
                  <span className="font-normal text-muted-foreground">
                    {formatDuration(
                      sessionsThen.reduce((sum, one) => sum + activeMs(segmentsOf(one), 0), 0),
                    )}
                  </span>
                </h3>
                <ul className="flex flex-col">
                  {sessionsThen.map((session) => (
                    <SessionRow
                      key={session.id}
                      session={session}
                      onManage={() => {
                        setViewing(session.id);
                      }}
                    />
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Focus analytics</h2>
          <ul aria-label="This week by day" className="flex h-24 items-end gap-2">
            {days.map((day) => (
              <li key={day.date} className="flex h-full flex-1 flex-col justify-end gap-1">
                <span
                  aria-hidden
                  className={cn('rounded-sm', day.ms > 0 ? 'bg-primary' : 'bg-muted')}
                  style={{ height: `${String(Math.max(4, (day.ms / most) * 100))}%` }}
                />
                <span className="text-center text-xs text-muted-foreground">
                  <span aria-hidden>{day.label}</span>
                  <span className="sr-only">
                    {day.date}: {formatDuration(day.ms)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          {summary.total === 0 ? (
            <p className="text-sm text-muted-foreground">No sessions to analyse {empty}.</p>
          ) : (
            <>
              <p>
                <span className="font-display text-5xl font-semibold tabular-nums">
                  {formatDuration(summary.total)}
                </span>{' '}
                <span className="text-sm text-muted-foreground">
                  in {summary.count} completed {summary.count === 1 ? 'session' : 'sessions'}
                </span>
              </p>
              <ul aria-label="Time by goal" className="flex flex-col gap-2">
                {summary.byGoal.map((goal) => (
                  <li key={goal.key} className="flex flex-col gap-1 text-sm">
                    <span className="flex justify-between gap-2">
                      <span className="min-w-0 wrap-anywhere">{goal.title}</span>
                      <span className="shrink-0 text-muted-foreground">
                        {formatDuration(goal.ms)} · {Math.round((goal.ms / summary.total) * 100)}%
                      </span>
                    </span>
                    <span aria-hidden className="h-2 rounded-full bg-muted">
                      <span
                        className={cn(
                          'block h-full rounded-full',
                          goal.color ? goalColorClasses[goal.color] : 'bg-primary',
                        )}
                        style={{ width: `${String((goal.ms / summary.total) * 100)}%` }}
                      />
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      </Canvas>
      <StartDialog
        open={starting}
        onClose={() => {
          setStarting(false);
        }}
      />
      <SessionDialog
        session={all.find((session) => session.id === viewing) ?? null}
        now={now}
        onClose={() => {
          setViewing(null);
        }}
      />
    </AppShell>
  );
}

/** What this week holds, and how many of its blocks went by without a session. */
function useWeekPlan(sessions: readonly Session[] | undefined) {
  const now = useNow();
  const date = now && toLocalDate(now);
  const { blocks, isPending } = useBlocks(date);
  if (!now || !date || !sessions || isPending) return null;
  const week = weekOf(date);
  const own = blocks.filter((block) => week.includes(block.date));
  const localNow = { date, minute: now.getHours() * 60 + now.getMinutes() };
  const isMissed = (block: (typeof own)[number]) => {
    const work = sessions
      .filter((session) => session.timeBlockId === block.id)
      .map((session) => ({ live: isLive(session.status), ms: 0 }));
    return outcomeOf(block, work, localNow).state === 'missed';
  };
  return { minutes: plannedMinutes(own), missed: own.filter(isMissed).length };
}

const startOf = (session: Session) =>
  clockAt(Date.parse(session.startedAt), session.timeZone ?? undefined);

/** Sessions under the day they started on, in the order they come. */
const byDay = (sessions: readonly Session[]) => [
  ...Map.groupBy(sessions, (session) => startOf(session).date),
];

/** This week's focused time by day, and the current run of days. */
function activity(sessions: readonly Session[], today: Date | null, now: number) {
  if (!today) return { days: [], streak: 0 };
  const date = toLocalDate(today);
  const msOn = (day: string) => {
    const start = new Date(`${day}T00:00:00`).getTime();
    const end = new Date(`${addDays(day, 1)}T00:00:00`).getTime();
    return sessions.reduce(
      (total, session) => total + activeMsBetween(segmentsOf(session), start, end, now),
      0,
    );
  };
  const worked = new Set(
    sessions.flatMap((session) =>
      daysWorked(segmentsOf(session), now, session.timeZone ?? undefined),
    ),
  );
  return {
    days: weekOf(date).map((day, index) => ({
      date: day,
      label: 'MTWTFSS'.charAt(index),
      ms: msOn(day),
    })),
    streak: currentStreak(worked, date),
  };
}

function Dot({ color }: Readonly<{ color: Session['goalColor'] }>) {
  return (
    <span
      aria-hidden
      className={cn('size-2 shrink-0 rounded-full', color ? goalColorClasses[color] : 'bg-primary')}
    />
  );
}

function SessionRow({ session, onManage }: Readonly<{ session: Session; onManage: () => void }>) {
  const { formatTime, timeRange } = useTimeFormat();
  const segments = segmentsOf(session);
  const { minute } = startOf(session);
  const spans = recordedSpans(segments, 0, session.timeZone ?? undefined);
  // From the first start to the last end, pauses included, as it took up the day.
  const last = spans.at(-1);
  const sameDay = last?.date === spans[0]?.date;
  const until = last && sameDay ? last.startMinute + last.durationMin - minute : null;

  return (
    <li>
      <button
        type="button"
        className="flex w-full cursor-pointer items-start gap-3 rounded-md px-2 py-2 text-left hover:bg-muted"
        onClick={onManage}
      >
        <span className="mt-1.5 flex">
          <Dot color={session.goalColor} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-medium wrap-anywhere">{session.title}</span>
          <span className="text-xs text-muted-foreground">
            {until === null ? formatTime(minute) : timeRange(minute, until)}
            {session.goalTitle && ` · ${session.goalTitle}`}
          </span>
          {session.reflection && (
            <span className="mt-1 line-clamp-2 text-sm wrap-anywhere">{session.reflection}</span>
          )}
        </span>
        <span className="shrink-0 text-sm tabular-nums">
          {formatDuration(activeMs(segments, 0))}
          {session.plannedMinutes !== null && (
            <span className="text-muted-foreground">
              {' '}
              of {formatMinutes(session.plannedMinutes)}
            </span>
          )}
        </span>
      </button>
    </li>
  );
}
