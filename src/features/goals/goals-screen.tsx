'use client';

import { Plus } from 'lucide-react';
import { useRef, useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { Canvas } from '@/components/layout/canvas';
import { FilterList } from '@/components/layout/filter-list';
import { SidebarSection } from '@/components/layout/sidebar-section';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { goalStatuses, type GoalStatus } from '@/domain/goals/goal';
import { moveId } from '@/domain/goals/order';
import { useGoalChange, useGoals } from './api';
import { ErrorMessage, MoveButtons } from './controls';
import { GoalCard } from './goal-card';
import { GoalForm } from './goal-form';
import { statusLabels } from './status';

const labels = goalStatuses.map((status) => statusLabels[status]);

export function GoalsScreen() {
  const [status, setStatus] = useState<GoalStatus>('ACTIVE');
  const [creating, setCreating] = useState(false);
  const newGoalButton = useRef<HTMLButtonElement>(null);
  const goals = useGoals();
  const reorder = useGoalChange();

  const shown = goals.data?.filter((goal) => goal.status === status) ?? [];
  const ids = shown.map((goal) => goal.id);

  function closeForm() {
    setCreating(false);
    newGoalButton.current?.focus();
  }

  function move(id: string, step: -1 | 1) {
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

  return (
    <AppShell
      workspace="goals"
      toolbar={<h1 className="sr-only">Goals</h1>}
      sidebar={
        <>
          <Button
            ref={newGoalButton}
            aria-expanded={creating}
            onClick={() => {
              setStatus('ACTIVE');
              setCreating(true);
            }}
          >
            <Plus aria-hidden />
            New goal
          </Button>
          <SidebarSection title="Filters">
            <FilterList
              options={labels}
              selected={statusLabels[status]}
              onSelect={(label) => {
                setStatus(goalStatuses.find((value) => statusLabels[value] === label) ?? status);
              }}
            />
          </SidebarSection>
        </>
      }
    >
      <Canvas className="gap-3 px-3 pt-3">
        <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-3">
          {creating && (
            <Card>
              <GoalForm onSaved={closeForm} onCancel={closeForm} />
            </Card>
          )}
          <ErrorMessage error={goals.error ?? reorder.error} />
          {goals.isPending && (
            <p role="status" className="m-auto text-sm text-muted-foreground">
              Loading goals…
            </p>
          )}
          {goals.data && shown.length === 0 && !creating && (
            <p className="m-auto text-sm text-muted-foreground">
              No {statusLabels[status].toLowerCase()} goals yet.
            </p>
          )}
          <ul aria-label={`${statusLabels[status]} goals`} className="flex flex-col gap-3">
            {shown.map((goal, index) => (
              <GoalCard
                key={goal.id}
                goal={goal}
                move={
                  <MoveButtons
                    name={goal.title}
                    isFirst={index === 0}
                    isLast={index === shown.length - 1}
                    onMove={(step) => {
                      move(goal.id, step);
                    }}
                  />
                }
              />
            ))}
          </ul>
        </div>
      </Canvas>
    </AppShell>
  );
}
