'use client';

import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useGoals } from '../goals/api';
import { lengthLabels, sessionLengths, useSessionLength } from '../settings/preferences';
import { useStartSession } from './session-provider';

/** Starts an unscheduled session. Both fields are optional, so Enter is enough. */
export function StartDialog({ open, onClose }: Readonly<{ open: boolean; onClose: () => void }>) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title="Start a session"
    >
      {open && <StartForm onStarted={onClose} />}
    </Dialog>
  );
}

function StartForm({ onStarted }: Readonly<{ onStarted: () => void }>) {
  const titleId = useId();
  const goalFieldId = useId();
  const goals = useGoals();
  const start = useStartSession();
  const [title, setTitle] = useState('');
  const [goalId, setGoalId] = useState('');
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
          { id, title, goalId: goalId || null, plannedMinutes: Number(length) || null },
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
