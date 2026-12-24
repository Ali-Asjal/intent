'use client';

import { useId, useState } from 'react';
import { Dialog } from '@/components/ui/dialog';
import { selectClasses } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useGoals } from '../goals/api';
import { TagField } from '../goals/tag-field';
import { useSessionLength } from '../settings/preferences';
import { useTimeFormat } from '../settings/use-clock';
import { useToday } from '../schedule/api';
import { keyOf } from '../schedule/requests';
import { sessionOnBlock } from '../schedule/session-on-block';
import { TimerPicker, useTimerChoice } from './timer-picker';
import { useStartSession } from './session-provider';
import { StartButton } from './start-button';
import { StartModeButtons } from './start-mode';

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
      <h3 className="text-sm font-medium">Planned today</h3>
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
  const [tag, setTag] = useState<string | null>(null);
  const milestoneFieldId = useId();
  const [milestoneId, setMilestoneId] = useState('');
  const goal = goals.data?.find((one) => one.id === goalId);
  const milestones = goal?.milestones.filter((one) => one.completedAt === null) ?? [];
  const [preferred] = useSessionLength();
  const timer = useTimerChoice(preferred);
  // One ID for this form, so pressing Start again after a lost reply starts nothing new.
  const [id] = useState(() => crypto.randomUUID());

  return (
    <form
      className="flex flex-col gap-3"
      // Enter must not choose between recording and not.
      onSubmit={(event) => {
        event.preventDefault();
      }}
    >
      <div className="flex flex-col gap-1">
        <Label htmlFor={titleId}>What are you working on? (optional)</Label>
        <Input
          id={titleId}
          // On a phone this would bring up the keyboard over the rest, and it can be left empty.
          autoFocus={window.matchMedia('(pointer: fine)').matches}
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
          className={selectClasses}
          value={goalId}
          onChange={(event) => {
            setGoalId(event.target.value);
            setMilestoneId('');
          }}
        >
          <option value="">No goal</option>
          {goals.data
            ?.filter((one) => one.status === 'ACTIVE')
            .map((one) => (
              <option key={one.id} value={one.id}>
                {one.title}
              </option>
            ))}
        </select>
        {goal?.tag && <p className="text-xs text-muted-foreground">Counts as {goal.tag}.</p>}
      </div>
      {!goal && <TagField value={tag} onChange={setTag} />}
      {milestones.length > 0 && (
        <div className="flex flex-col gap-1">
          <Label htmlFor={milestoneFieldId}>Milestone (optional)</Label>
          <select
            id={milestoneFieldId}
            className={selectClasses}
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
      <TimerPicker choice={timer} stopwatchLength />
      {start.error && (
        <p role="alert" className="text-sm">
          {start.error.message}
        </p>
      )}
      <StartModeButtons
        disabled={start.isPending}
        onChoose={(record) => {
          start.mutate(
            {
              id,
              title,
              goalId: goalId || null,
              milestoneId: milestoneId || null,
              tag: goalId ? null : tag,
              ...timer.request,
              record,
            },
            { onSuccess: onStarted },
          );
        }}
      />
    </form>
  );
}
