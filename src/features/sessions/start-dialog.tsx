'use client';

import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useGoals } from '../goals/api';
import { lengthLabels, sessionLengths, useSessionLength } from '../settings/preferences';
import { useTimeFormat } from '../settings/use-clock';
import { useToday } from '../schedule/api';
import { keyOf } from '../schedule/requests';
import { sessionOnBlock } from '../schedule/session-on-block';
import { useStartSession } from './session-provider';
import { StartButton } from './start-button';

/** Starts a session on today's plan, or on anything else. Every field is optional. */
export function StartDialog({ open, onClose }: Readonly<{ open: boolean; onClose: () => void }>) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title="Start a session"
    >
      {open && (
        <div className="flex flex-col gap-4">
          <PlannedToday onStarted={onClose} />
          <StartForm onStarted={onClose} />
        </div>
      )}
    </Dialog>
  );
}

/** Today's deep work and tasks that are not over yet. Any of them starts with one press. */
function PlannedToday({ onStarted }: Readonly<{ onStarted: () => void }>) {
  const { timeRange } = useTimeFormat();
  const today = useToday();
  if (!today) return null;
  const { now } = today;
  const blocks = today.blocks.filter(
    (block) =>
      block.kind !== 'EVENT' &&
      !block.completed &&
      (block.startMinute === null || block.startMinute + (block.durationMin ?? 0) > now.minute),
  );
  if (blocks.length === 0) return null;

  return (
    <section aria-label="Planned today" className="flex flex-col gap-2 border-b pb-4">
      <h3 className="font-sans text-sm font-medium">Planned today</h3>
      {blocks.map((block) => (
        <StartButton
          key={keyOf(block)}
          variant="outline"
          className="justify-start"
          sessionOn={sessionOnBlock(block, now)}
          onStarted={onStarted}
        >
          <span className="min-w-0 flex-1 truncate text-left">{block.title}</span>{' '}
          <span className="shrink-0 text-muted-foreground">
            {timeRange(block.startMinute, block.durationMin)}
          </span>
        </StartButton>
      ))}
    </section>
  );
}

function StartForm({ onStarted }: Readonly<{ onStarted: () => void }>) {
  const titleId = useId();
  const goalFieldId = useId();
  const goals = useGoals();
  const start = useStartSession();
  const [title, setTitle] = useState('');
  const [goalId, setGoalId] = useState('');
  const milestoneFieldId = useId();
  const [milestoneId, setMilestoneId] = useState('');
  const milestones =
    goals.data
      ?.find((goal) => goal.id === goalId)
      ?.milestones.filter((one) => one.completedAt === null) ?? [];
  const lengthId = useId();
  const [preferred] = useSessionLength();
  const [length, setLength] = useState<string>(preferred);
  // One ID for this form, so pressing Start again after a lost reply starts nothing new.
  const [id] = useState(() => crypto.randomUUID());

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        start.mutate(
          {
            id,
            title,
            goalId: goalId || null,
            milestoneId: milestoneId || null,
            plannedMinutes: Number(length) || null,
          },
          { onSuccess: onStarted },
        );
      }}
    >
      <div className="flex flex-col gap-1">
        <Label htmlFor={titleId}>What are you working on? (optional)</Label>
        <Input
          id={titleId}
          autoFocus
          maxLength={120}
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
          }}
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={goalFieldId}>Goal (optional)</Label>
        <select
          id={goalFieldId}
          className="h-9 rounded-md border border-input bg-card px-2 text-sm"
          value={goalId}
          onChange={(event) => {
            setGoalId(event.target.value);
            setMilestoneId('');
          }}
        >
          <option value="">No goal</option>
          {goals.data
            ?.filter((goal) => goal.status === 'ACTIVE')
            .map((goal) => (
              <option key={goal.id} value={goal.id}>
                {goal.title}
              </option>
            ))}
        </select>
      </div>
      {milestones.length > 0 && (
        <div className="flex flex-col gap-1">
          <Label htmlFor={milestoneFieldId}>Milestone (optional)</Label>
          <select
            id={milestoneFieldId}
            className="h-9 rounded-md border border-input bg-card px-2 text-sm"
            value={milestoneId}
            onChange={(event) => {
              setMilestoneId(event.target.value);
            }}
          >
            <option value="">No milestone</option>
            {milestones.map((one) => (
              <option key={one.id} value={one.id}>
                {one.title}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="flex flex-col gap-1">
        <Label htmlFor={lengthId}>Length</Label>
        <select
          id={lengthId}
          className="h-9 rounded-md border border-input bg-card px-2 text-sm"
          value={length}
          onChange={(event) => {
            setLength(event.target.value);
          }}
        >
          {sessionLengths.map((value) => (
            <option key={value} value={value}>
              {lengthLabels[value]}
            </option>
          ))}
        </select>
      </div>
      {start.error && (
        <p role="alert" className="text-sm">
          {start.error.message}
        </p>
      )}
      <Button type="submit" disabled={start.isPending}>
        Start
      </Button>
    </form>
  );
}
