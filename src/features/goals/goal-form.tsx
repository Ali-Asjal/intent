'use client';

import { useId, useState, type SyntheticEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Goal } from '@/contracts/goals';
import type { GoalColor } from '@/domain/goals/goal';
import { useGoalChange } from './api';
import { ColorPicker } from '../schedule/color-picker';
import { ErrorMessage } from './controls';
import { TagField } from './tag-field';

type GoalFormProps = {
  /** The goal being edited. Leave out to create one. */
  goal?: Goal;
  onSaved: () => void;
  onCancel: () => void;
};

export function GoalForm({ goal, onSaved, onCancel }: GoalFormProps) {
  const id = useId();
  const change = useGoalChange();
  const [title, setTitle] = useState(goal?.title ?? '');
  const [why, setWhy] = useState(goal?.why ?? '');
  const [tag, setTag] = useState(goal?.tag ?? null);
  const [color, setColor] = useState<GoalColor>(goal?.color ?? 'indigo');
  const [targetDate, setTargetDate] = useState(goal?.targetDate ?? '');

  function submit(event: SyntheticEvent) {
    event.preventDefault();
    const body = { title, why: why.trim() || null, tag, color, targetDate: targetDate || null };
    change.mutate(
      goal
        ? { method: 'PATCH', path: `/goals/${goal.id}`, body }
        : { method: 'POST', path: '/goals', body },
      { onSuccess: onSaved },
    );
  }

  return (
    <form
      aria-label={goal ? `Edit ${goal.title}` : 'New goal'}
      onSubmit={submit}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onCancel();
      }}
      className="flex flex-col gap-3"
    >
      <div className="flex flex-col gap-1">
        <Label htmlFor={`${id}-title`}>Title</Label>
        <Input
          id={`${id}-title`}
          autoFocus
          required
          maxLength={120}
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
          }}
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`${id}-why`}>Why it matters (optional)</Label>
        <Input
          id={`${id}-why`}
          maxLength={500}
          value={why}
          onChange={(event) => {
            setWhy(event.target.value);
          }}
        />
      </div>
      <TagField value={tag} onChange={setTag} />
      <div className="flex flex-wrap gap-x-6 gap-y-3">
        <div className="flex flex-col gap-1">
          <Label htmlFor={`${id}-date`}>Target date (optional)</Label>
          <Input
            id={`${id}-date`}
            type="date"
            className="w-44"
            value={targetDate}
            onChange={(event) => {
              setTargetDate(event.target.value);
            }}
          />
        </div>
        <ColorPicker value={color} onChange={setColor} automatic={false} showLegend />
      </div>
      <ErrorMessage error={change.error} />
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={change.isPending}>
          {goal ? 'Save' : 'Create goal'}
        </Button>
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
