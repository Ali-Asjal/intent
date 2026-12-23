'use client';

import { MoreHorizontal, Video } from 'lucide-react';
import { useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { Canvas } from '@/components/layout/canvas';
import { FilterList } from '@/components/layout/filter-list';
import { SidebarSection } from '@/components/layout/sidebar-section';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/components/ui/cn';
import type { Session } from '@/contracts/sessions';
import { addDays, toLocalDate, weekOf } from '@/domain/schedule/calendar';
import { isFinished } from '@/domain/sessions/session';
import { currentStreak } from '@/domain/sessions/streak';
import { timeByGoal } from '@/domain/sessions/summary';
import { activeMs, activeMsBetween, formatDuration } from '@/domain/sessions/time';
import { goalBorderClasses, goalColorClasses } from '../goals/colors';
import { segmentsOf, useSessions, useTodayStart } from './api';
import { startFormat } from './format';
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
          <SidebarSection title="Time by goal">
            {summary.byGoal.length === 0 ? (
              <p className="text-sm text-muted-foreground">No focused time {empty}.</p>
            ) : (
              <ul className="flex flex-col gap-1 text-sm">
                {summary.byGoal.map((goal) => (
                  <li key={goal.key} className="flex items-center gap-2">
                    <Dot color={goal.color} />
                    <span className="min-w-0 flex-1 truncate">{goal.title}</span>
                    <span className="shrink-0 text-muted-foreground">
                      {formatDuration(goal.ms)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </SidebarSection>
          <SidebarSection title="This week">
            <dl className="grid grid-cols-[1fr_auto] gap-y-1 text-sm">
              <dt className="text-muted-foreground">Focused</dt>
              <dd>{formatDuration(thisWeek.total)}</dd>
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
          <h2 className="text-lg font-semibold">Timelapse gallery</h2>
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
            <p className="m-auto text-sm text-muted-foreground">No completed sessions {empty}.</p>
          )}
          <ul
            aria-label="Completed sessions"
            className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-3"
          >
            {finished.map((session) => (
              <SessionCard
                key={session.id}
                session={session}
                onManage={() => {
                  setViewing(session.id);
                }}
              />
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
      session.segments.map((segment) => toLocalDate(new Date(segment.startedAt))),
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

function SessionCard({ session, onManage }: Readonly<{ session: Session; onManage: () => void }>) {
  return (
    <li className="flex flex-col gap-2 overflow-hidden rounded-xl border bg-card pb-3">
      {/* Where the recording will appear once sessions can be filmed. */}
      <div
        className={cn(
          'flex aspect-video flex-col items-center justify-center gap-1 border-b-4 text-xs text-muted-foreground',
          // Faint hatching marks an empty frame.
          'bg-[repeating-linear-gradient(135deg,var(--muted)_0_10px,transparent_10px_20px)]',
          session.goalColor ? goalBorderClasses[session.goalColor] : 'border-primary',
        )}
      >
        <Video aria-hidden className="size-5" />
        No timelapse
      </div>
      <div className="flex flex-col gap-1 px-3">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-base font-semibold wrap-anywhere">{session.title}</h3>
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label={`Manage ${session.title}`}
            onClick={onManage}
          >
            <MoreHorizontal aria-hidden />
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          <time dateTime={session.startedAt}>
            {startFormat.format(new Date(session.startedAt))}
          </time>
          {' · '}
          {formatDuration(activeMs(segmentsOf(session), 0))}
        </p>
        {session.goalTitle && (
          <p className="flex items-center gap-2 text-xs">
            <Dot color={session.goalColor} />
            <span className="min-w-0 truncate">{session.goalTitle}</span>
          </p>
        )}
        {session.reflection && (
          <p className="line-clamp-3 text-sm wrap-anywhere">{session.reflection}</p>
        )}
      </div>
    </li>
  );
}
