'use client';

import { useMemo } from 'react';
import type { Session } from '@/contracts/sessions';
import { tagKey } from '@/domain/goals/tag';
import { toLocalDate, type LocalDate } from '@/domain/schedule/calendar';
import { slicesOf, type Frame, type Slice } from '@/domain/sessions/stats';
import { segmentsOf, useSessions, useTodayStart } from '../sessions/api';
import { tagStyles } from './tags';

const allTags = 'All tags';
const allGoals = 'All goals';
const noGoal = 'No goal';

/** What the Stats page shows. Kept above it, so that watching a timelapse doesn't lose it. */
export type StatsView = {
  frame: Frame;
  /** A day within the time shown, or `null` to follow today. */
  date: LocalDate | null;
  /** Another month being looked through on the calendar, or `null` for that of `date`. */
  month: LocalDate | null;
  tag: string;
  goal: string;
};

export const firstView: StatsView = {
  frame: 'Week',
  date: null,
  month: null,
  tag: allTags,
  goal: allGoals,
};

export type Entry = Slice & { session: Session };

/** `active` is whether they are on screen. Nothing is added up while they aren't. */
export function useStats(view: StatsView, active: boolean) {
  const start = useTodayStart();
  const today = start && toLocalDate(start);
  // All of them at once: streaks and bests look back over everything.
  const query = useSessions(start ? undefined : null);
  const sessions = query.data?.sessions;
  // Totals are as of when the list arrived. The dock shows the running timer.
  const now = query.dataUpdatedAt + (query.data?.offset ?? 0);

  return useMemo(() => {
    const all = (active && sessions) || [];
    const style = tagStyles(all);
    const tagOf = (session: Session) => style(session.tag);
    const goalOf = (session: Session) => session.goalTitle ?? noGoal;

    const tags = [...new Map(all.map((one) => [tagOf(one).name, tagOf(one)])).values()]
      .sort((a, b) => a.order - b.order)
      .map((one) => one.name);
    const goals = [...new Set(all.map(goalOf))].sort(
      (a, b) => Number(a === noGoal) - Number(b === noGoal),
    );
    // A filter whose last session has gone no longer applies.
    const tag = tags.includes(view.tag) ? view.tag : allTags;
    const goal = goals.includes(view.goal) ? view.goal : allGoals;

    const shown = all.filter(
      (session) =>
        (tag === allTags || tagKey(tagOf(session).name) === tagKey(tag)) &&
        (goal === allGoals || goalOf(session) === goal),
    );
    const entries: Entry[] = shown.flatMap((session) =>
      slicesOf(segmentsOf(session), now, session.timeZone ?? undefined).map((slice) => ({
        ...slice,
        session,
      })),
    );
    return {
      sessions: shown,
      entries,
      style,
      filtered: tag !== allTags || goal !== allGoals,
      tag: { selected: tag, options: [allTags, ...tags] },
      goal: { selected: goal, options: [allGoals, ...goals] },
      today,
      now,
      isPending: query.isPending || today === null,
      error: query.error,
    };
  }, [active, sessions, now, today, view.tag, view.goal, query.isPending, query.error]);
}

export type Stats = ReturnType<typeof useStats>;
