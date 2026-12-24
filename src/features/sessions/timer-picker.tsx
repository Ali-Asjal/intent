'use client';

import { Hourglass, Timer, TimerReset, type LucideIcon } from 'lucide-react';
import { useId, useState } from 'react';
import { segmentedGroup, segmentedItem } from '@/components/layout/segmented';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { minLength } from '@/domain/sessions/length';
import {
  pomodoroFields,
  pomodoroLimits,
  pomodoroPresets,
  writePomodoro,
  type Pomodoro,
} from '@/domain/sessions/pomodoro';
import type { TimerMode } from '@/domain/sessions/timer';
import { useAutoRounds, usePomodoro, useTimerMode } from '../settings/preferences';
import { LengthPicker } from './length-picker';

export const timerLabels: Record<TimerMode, string> = {
  STOPWATCH: 'Stopwatch',
  COUNTDOWN: 'Countdown',
  POMODORO: 'Pomodoro',
};

const modes: { mode: TimerMode; Icon: LucideIcon; hint: string }[] = [
  { mode: 'STOPWATCH', Icon: Timer, hint: 'Counts up until you finish.' },
  { mode: 'COUNTDOWN', Icon: Hourglass, hint: 'Counts down, and tells you when time is up.' },
  { mode: 'POMODORO', Icon: TimerReset, hint: 'Rounds of focus with breaks between them.' },
];

/** What a countdown starts from when no length was set. */
const usualCountdown = 25;

/** How a session will be timed, starting as the last one was. */
export function useTimerChoice(initialLength: number) {
  const [mode, setMode] = useTimerMode();
  const [pomodoro, setPomodoro] = usePomodoro();
  const [length, setLength] = useState(initialLength);
  // The top of the dial means open-ended, which there is no counting down from.
  const countdown = length || usualCountdown;
  return {
    mode,
    setMode,
    pomodoro,
    setPomodoro,
    length: mode === 'COUNTDOWN' ? countdown : length,
    setLength: (minutes: number) => {
      setLength(mode === 'COUNTDOWN' ? Math.max(minutes, minLength) : minutes);
    },
    /** The part of a start request that says how to time it. */
    request: {
      timerMode: mode,
      pomodoro: mode === 'POMODORO' ? pomodoro : null,
      plannedMinutes:
        mode === 'POMODORO' ? null : mode === 'COUNTDOWN' ? countdown : length || null,
    },
  };
}

type TimerPickerProps = {
  choice: ReturnType<typeof useTimerChoice>;
  /** Whether a stopwatch is offered a length too, to measure it against. */
  stopwatchLength: boolean;
};

export function TimerPicker({ choice, stopwatchLength }: Readonly<TimerPickerProps>) {
  const { mode, setMode, length, setLength } = choice;
  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label="Timer" className={cn(segmentedGroup, 'w-full')}>
        {modes.map((one) => (
          <Button
            key={one.mode}
            variant="ghost"
            size="sm"
            aria-pressed={mode === one.mode}
            className={cn(segmentedItem(mode === one.mode), 'min-w-0 flex-1 gap-1.5 px-1.5')}
            onClick={() => {
              setMode(one.mode);
            }}
          >
            <one.Icon aria-hidden className="max-[22.5rem]:hidden" />
            {timerLabels[one.mode]}
          </Button>
        ))}
      </div>
      <p className="text-center text-xs text-muted-foreground">
        {modes.find((one) => one.mode === mode)?.hint}
      </p>
      {(mode === 'COUNTDOWN' || (mode === 'STOPWATCH' && stopwatchLength)) && (
        <LengthPicker value={length} onChange={setLength} />
      )}
      {mode === 'POMODORO' && <Rounds value={choice.pomodoro} onChange={choice.setPomodoro} />}
    </div>
  );
}

const fieldLabels: Record<keyof Pomodoro, string> = {
  focusMinutes: 'Focus',
  breakMinutes: 'Break',
  longBreakMinutes: 'Long break',
  longBreakEvery: 'Long break after',
};

function Rounds({
  value,
  onChange,
}: Readonly<{ value: Pomodoro; onChange: (value: Pomodoro) => void }>) {
  const autoId = useId();
  const [auto, setAuto] = useAutoRounds();
  return (
    <fieldset className="flex min-w-0 flex-col gap-3">
      <legend className="sr-only">Rounds</legend>
      <div role="group" aria-label="Usual rounds" className="flex flex-wrap justify-center gap-1.5">
        {pomodoroPresets.map((preset) => {
          const chosen = writePomodoro(preset) === writePomodoro(value);
          return (
            <Button
              key={writePomodoro(preset)}
              variant="outline"
              size="sm"
              aria-pressed={chosen}
              aria-label={`${String(preset.focusMinutes)} / ${String(preset.breakMinutes)} minutes of focus and break`}
              className={cn(
                'h-7 rounded-full px-3 text-xs tabular-nums',
                chosen &&
                  'border-transparent bg-foreground text-background hover:border-transparent hover:bg-foreground',
              )}
              onClick={() => {
                onChange(preset);
              }}
            >
              {preset.focusMinutes} / {preset.breakMinutes}
            </Button>
          );
        })}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {pomodoroFields.map((field) => (
          <NumberField
            // Starts over when a preset changes it from outside.
            key={`${field}:${String(value[field])}`}
            label={fieldLabels[field]}
            unit={field === 'longBreakEvery' ? 'rounds' : 'min'}
            {...pomodoroLimits[field]}
            value={value[field]}
            onChange={(next) => {
              onChange({ ...value, [field]: next });
            }}
          />
        ))}
      </div>
      <label htmlFor={autoId} className="flex items-center gap-2 text-sm">
        <input
          id={autoId}
          type="checkbox"
          className="size-4"
          checked={auto}
          onChange={(event) => {
            setAuto(event.target.checked);
          }}
        />
        Start each round by itself after a break
      </label>
    </fieldset>
  );
}

type NumberFieldProps = {
  label: string;
  unit: string;
  min: number;
  max: number;
  value: number;
  onChange: (value: number) => void;
};

/** A whole number, taken on leaving the box, so that typing can pass through one out of range. */
function NumberField({ label, unit, min, max, value, onChange }: Readonly<NumberFieldProps>) {
  const id = useId();
  const [typed, setTyped] = useState(String(value));

  function settle() {
    const number = Math.round(Number(typed));
    const next = typed.trim() === '' || Number.isNaN(number) ? value : number;
    const kept = Math.min(max, Math.max(min, next));
    setTyped(String(kept));
    if (kept !== value) onChange(kept);
  }

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          aria-describedby={`${id}-unit`}
          className="pr-16 tabular-nums"
          value={typed}
          onChange={(event) => {
            setTyped(event.target.value);
          }}
          onBlur={settle}
        />
        <span
          id={`${id}-unit`}
          className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground"
        >
          {unit}
        </span>
      </div>
    </div>
  );
}
