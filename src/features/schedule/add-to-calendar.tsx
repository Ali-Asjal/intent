'use client';

import { CalendarPlus } from 'lucide-react';
import { useId, useState, type SyntheticEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatMinute, parseTime, repeats, type Repeat } from '@/domain/schedule/blocks';
import { toLocalDate } from '@/domain/schedule/calendar';
import { useBlockChange } from './api';
import { weekdayName } from './format';

const durations = [
  [15, '15 minutes'],
  [30, '30 minutes'],
  [45, '45 minutes'],
  [60, '1 hour'],
  [90, '1.5 hours'],
  [120, '2 hours'],
  [180, '3 hours'],
  [240, '4 hours'],
] as const;

const fieldClasses = 'rounded-md border border-input bg-card px-3 text-sm disabled:opacity-50';

type Milestone = { id: string; title: string };

export function AddToCalendar({ milestone }: Readonly<{ milestone: Milestone }>) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        aria-label={`Add to calendar: ${milestone.title}`}
        onClick={() => {
          setOpen(true);
        }}
      >
        <CalendarPlus aria-hidden />
        Add to calendar
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title="Add to calendar">
        <BlockForm
          milestone={milestone}
          onDone={() => {
            setOpen(false);
          }}
        />
      </Dialog>
    </>
  );
}

// Mounted each time the dialog opens, so the date and time start from now.
function BlockForm({ milestone, onDone }: { milestone: Milestone; onDone: () => void }) {
  const id = useId();
  const change = useBlockChange();
  const [now] = useState(() => new Date());
  const [title, setTitle] = useState(milestone.title);
  const [date, setDate] = useState(() => toLocalDate(now));
  const [time, setTime] = useState(() => formatMinute(Math.min(now.getHours() + 1, 23) * 60));
  const [duration, setDuration] = useState(60);
  const [allDay, setAllDay] = useState(false);
  const [repeat, setRepeat] = useState<Repeat>('none');
  const [notes, setNotes] = useState('');

  const repeatLabels: Record<Repeat, string> = {
    none: 'Does not repeat',
    daily: 'Daily',
    weekdays: 'Every weekday (Monday to Friday)',
    weekly: date ? `Weekly on ${weekdayName.format(date)}` : 'Weekly',
  };

  function submit(event: SyntheticEvent) {
    event.preventDefault();
    change.mutate(
      {
        method: 'POST',
        path: '/blocks',
        body: {
          title,
          notes: notes.trim() || null,
          date,
          startMinute: allDay ? null : parseTime(time),
          durationMin: allDay ? null : duration,
          repeat,
          milestoneId: milestone.id,
        },
      },
      { onSuccess: onDone },
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <Label htmlFor={`${id}-title`}>Title</Label>
        <Input
          id={`${id}-title`}
          required
          maxLength={120}
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
          }}
        />
      </div>
      <div className="flex flex-wrap gap-3">
        <div className="flex flex-col gap-1">
          <Label htmlFor={`${id}-date`}>Date</Label>
          <Input
            id={`${id}-date`}
            type="date"
            required
            className="w-40"
            value={date}
            onChange={(event) => {
              setDate(event.target.value);
            }}
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor={`${id}-time`}>Time</Label>
          <Input
            id={`${id}-time`}
            type="time"
            required={!allDay}
            disabled={allDay}
            className="w-28"
            value={time}
            onChange={(event) => {
              setTime(event.target.value);
            }}
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor={`${id}-duration`}>Length</Label>
          <select
            id={`${id}-duration`}
            disabled={allDay}
            className={`h-9 ${fieldClasses}`}
            value={duration}
            onChange={(event) => {
              setDuration(Number(event.target.value));
            }}
          >
            {durations.map(([minutes, label]) => (
              <option key={minutes} value={minutes}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-4 accent-primary"
          checked={allDay}
          onChange={(event) => {
            setAllDay(event.target.checked);
          }}
        />
        All day
      </label>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`${id}-repeat`}>Repeat</Label>
        <select
          id={`${id}-repeat`}
          className={`h-9 ${fieldClasses}`}
          value={repeat}
          onChange={(event) => {
            setRepeat(repeats.find((value) => value === event.target.value) ?? 'none');
          }}
        >
          {repeats.map((value) => (
            <option key={value} value={value}>
              {repeatLabels[value]}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`${id}-notes`}>Description (optional)</Label>
        <textarea
          id={`${id}-notes`}
          rows={3}
          maxLength={2000}
          className={`py-2 ${fieldClasses}`}
          value={notes}
          onChange={(event) => {
            setNotes(event.target.value);
          }}
        />
      </div>
      {change.error && (
        <p role="alert" className="text-sm">
          {change.error.message}
        </p>
      )}
      <Button type="submit" className="self-end" disabled={change.isPending}>
        Save
      </Button>
    </form>
  );
}
