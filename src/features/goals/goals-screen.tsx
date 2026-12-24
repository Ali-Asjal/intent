'use client';

import { Plus } from 'lucide-react';
import { useRef, useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { Canvas } from '@/components/layout/canvas';
import { FilterList } from '@/components/layout/filter-list';
import { SidebarSection } from '@/components/layout/sidebar-section';
import { useMediaQuery, useStoredChoice } from '@/components/layout/browser-state';
import { Button } from '@/components/ui/button';
import { ChoiceMenu } from '@/components/ui/choice-menu';
import { cn } from '@/components/ui/cn';
import { Card } from '@/components/ui/card';
import { goalStatuses, type GoalStatus } from '@/domain/goals/goal';
import { moveId } from '@/domain/goals/order';
import { toLocalDate, weekOf } from '@/domain/schedule/calendar';
import { activeMs, activeMsBetween } from '@/domain/sessions/time';
import { segmentsOf, useSessions, useTodayStart } from '../sessions/api';
import { useGoalChange, useGoals } from './api';
import { ErrorMessage } from './controls';
import { GoalCard, GoalRow } from './goal-card';
import { goalLayouts, type GoalLayout } from './layouts';
import { GoalForm } from './goal-form';
import { statusLabels } from './status';

const labels = goalStatuses.map((status) => statusLabels[status]);

/** Gives the focused time on a goal, this week and in all. */
function useGoalTime() {
  const today = useTodayStart();
  const sessions = useSessions(undefined);
  const { data, dataUpdatedAt } = sessions;
  const now = dataUpdatedAt + (data?.offset ?? 0);
  const monday = today && weekOf(toLocalDate(today))[0];
  const since = monday ? new Date(`${monday}T00:00:00`).getTime() : null;

  return (goalId: string) => {
    if (!data || since === null) return null;
    const own = data.sessions.filter((session) => session.goalId === goalId).map(segmentsOf);
    return {
      week: own.reduce((sum, one) => sum + activeMsBetween(one, since, Infinity, now), 0),
      total: own.reduce((sum, one) => sum + activeMs(one, now), 0),
    };
  };
}

export function GoalsScreen() {
  const [status, setStatus] = useState<GoalStatus>('ACTIVE');
  const [creating, setCreating] = useState(false);
  const newGoalButton = useRef<HTMLButtonElement>(null);
  const headerButton = useRef<HTMLButtonElement>(null);
  const goals = useGoals();
  const reorder = useGoalChange();
  const timeOn = useGoalTime();

  const [layout, setLayout] = useStoredChoice<GoalLayout>(
    'intent:goal-layout',
    goalLayouts.map((one) => one.value),
    'list',
  );
  const wide = useMediaQuery('(min-width: 40rem)', true);
  /** The goal opened from its row, and the one last folded away, which takes the focus back. */
  const [opened, setOpened] = useState<string | null>(null);
  const [folded, setFolded] = useState<string | null>(null);

  const goalsIn = (one: GoalStatus) => goals.data?.filter((goal) => goal.status === one) ?? [];
  const shown = goalsIn(status);

  function closeForm() {
    setCreating(false);
    newGoalButton.current?.focus();
    // In a narrow window that one is in the closed drawer, and can't take the focus.
    if (document.activeElement !== newGoalButton.current) headerButton.current?.focus();
  }

  function move(status: GoalStatus, id: string, step: -1 | 1) {
    const ids = goalsIn(status).map((goal) => goal.id);
    const order = moveId(ids, id, step);
    reorder.mutate({
      method: 'PUT',
      path: '/goals/order',
      body: { status, ids: order },
      // Swaps the listed goals into their new places and leaves the others where they are.
      optimistic: (all) => {
        const queue = order.flatMap((next) => all.filter((goal) => goal.id === next));
        return all.map((goal) => (goal.status === status ? (queue.shift() ?? goal) : goal));
      },
    });
  }

  const cards = (status: GoalStatus) => {
    const list = goalsIn(status);
    return list.map((goal, index) => (
      <li key={goal.id} className="min-w-0">
        {layout === 'compact' && opened !== goal.id ? (
          <GoalRow
            goal={goal}
            focused={folded === goal.id}
            onOpen={() => {
              setOpened(goal.id);
            }}
          />
        ) : (
          <GoalCard
            goal={goal}
            time={timeOn(goal.id)}
            compact={!wide || layout === 'grid' || layout === 'board'}
            place={{
              isFirst: index === 0,
              isLast: index === list.length - 1,
              onMove: (step) => {
                move(status, goal.id, step);
              },
            }}
            onCollapse={
              layout === 'compact'
                ? () => {
                    setOpened(null);
                    setFolded(goal.id);
                  }
                : undefined
            }
          />
        )}
      </li>
    ));
  };

  return (
    <AppShell
      workspace="goals"
      // Wider windows say where they are with the switcher.
      toolbar={<h1 className="px-1 text-base font-semibold sm:sr-only">Goals</h1>}
      actions={
        <>
          <ChoiceMenu noun="layout" value={layout} options={goalLayouts} onChange={setLayout} />
          <Button
            ref={headerButton}
            variant="ghost"
            size="icon"
            className="lg:hidden"
            aria-label="New goal"
            onClick={() => {
              setStatus('ACTIVE');
              setCreating(true);
            }}
          >
            <Plus aria-hidden />
          </Button>
        </>
      }
      sidebar={
        <>
          <Button
            ref={newGoalButton}
            data-dismiss
            aria-expanded={creating}
            onClick={() => {
              setStatus('ACTIVE');
              setCreating(true);
            }}
          >
            <Plus aria-hidden />
            New goal
          </Button>
          {/* The board has every status side by side already. */}
          {layout !== 'board' && (
            <SidebarSection title="Filters">
              <FilterList
                options={labels}
                selected={statusLabels[status]}
                onSelect={(label) => {
                  setStatus(goalStatuses.find((value) => statusLabels[value] === label) ?? status);
                }}
              />
            </SidebarSection>
          )}
        </>
      }
    >
      <Canvas className="gap-3 px-3 pt-3">
        <div
          className={cn(
            'mx-auto flex w-full flex-1 flex-col gap-3',
            (layout === 'list' || layout === 'compact') && 'max-w-3xl',
          )}
        >
          {creating && (
            <Card className="mx-auto w-full max-w-3xl">
              <GoalForm onSaved={closeForm} onCancel={closeForm} />
            </Card>
          )}
          <ErrorMessage error={goals.error ?? reorder.error} />
          {goals.isPending && (
            <p role="status" className="m-auto text-sm text-muted-foreground">
              Loading goals…
            </p>
          )}
          {goals.data && shown.length === 0 && !creating && layout !== 'board' && (
            <div className="m-auto flex flex-col items-center gap-3 text-center">
              <p className="text-sm text-muted-foreground">
                No {statusLabels[status].toLowerCase()} goals yet.
              </p>
              {status === 'ACTIVE' && (
                <Button
                  onClick={() => {
                    setCreating(true);
                  }}
                >
                  <Plus aria-hidden />
                  Add your first goal
                </Button>
              )}
            </div>
          )}
          {layout === 'board' && goals.data ? (
            <div className="-mx-3 flex flex-1 snap-x scroll-px-3 gap-3 overflow-x-auto px-3 pb-2">
              {goalStatuses.map((one) => (
                <section
                  key={one}
                  aria-label={statusLabels[one]}
                  className="flex w-[min(20rem,85%)] shrink-0 snap-start flex-col gap-3 xl:w-auto xl:min-w-0 xl:flex-1"
                >
                  <h2 className="flex items-center gap-2 px-1 text-sm font-semibold">
                    {statusLabels[one]}
                    <span className="font-normal text-muted-foreground tabular-nums">
                      {goalsIn(one).length}
                    </span>
                  </h2>
                  <ul
                    aria-label={`${statusLabels[one]} goals`}
                    className="flex min-h-24 flex-1 flex-col gap-3 rounded-xl bg-muted/35 p-2"
                  >
                    {cards(one)}
                  </ul>
                </section>
              ))}
            </div>
          ) : (
            <ul
              aria-label={`${statusLabels[status]} goals`}
              className={cn(
                layout === 'grid'
                  ? 'grid grid-cols-[repeat(auto-fill,minmax(min(100%,21rem),1fr))] gap-3'
                  : 'flex flex-col',
                layout === 'list' && 'gap-3',
                layout === 'compact' && 'gap-1.5',
              )}
            >
              {cards(status)}
            </ul>
          )}
        </div>
      </Canvas>
    </AppShell>
  );
}
