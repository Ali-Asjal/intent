'use client';

import { Coffee, Minimize2, Pause, Play, SkipForward, Square } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useEffect, useEffectEvent, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { fieldClasses } from '@/components/ui/field';
import type { Session } from '@/contracts/sessions';
import { recoveryEnd } from '@/domain/capture/capture';
import type { Phase, Pomodoro } from '@/domain/sessions/pomodoro';
import { activeMs, formatDuration, formatTimer } from '@/domain/sessions/time';
import type { Reading } from '@/domain/sessions/timer';
import { goalColorClasses } from '../goals/colors';
import { CameraPanel, CameraPreview } from '../recording/camera-panel';
import { useRecording } from '../recording/context';
import { segmentsOf, useSessionChange } from './api';
import { dockButtonId } from './session-provider';
import { isResting, isTicking, readingOf, stateText, timerText } from './timer-words';
import { useTicker } from './use-ticker';

type FocusViewProps = {
  session: Session;
  /** How far the browser's clock is behind the server's. */
  offset: number;
  onMinimise: () => void;
  onFinished: (session: Session) => void;
};

function goneOf(session: Session, { phase, ms, kind }: Reading, elapsed: number): number | null {
  if (kind === 'over') return 1;
  if (session.pomodoro && phase) {
    const { focusMinutes, breakMinutes, longBreakMinutes } = session.pomodoro;
    const minutes = { focus: focusMinutes, break: breakMinutes, 'long-break': longBreakMinutes };
    return 1 - ms / (minutes[phase.name] * 60_000);
  }
  return session.plannedMinutes === null ? null : elapsed / (session.plannedMinutes * 60_000);
}

/** The rounds up to the next long break, and which of them are done. */
function RoundMarks({ pomodoro, phase }: Readonly<{ pomodoro: Pomodoro; phase: Phase }>) {
  const { longBreakEvery } = pomodoro;
  const done = phase.name === 'focus' ? phase.round - 1 : phase.round;
  // A long break shows the set it ends, not an empty new one.
  const inSet = phase.name === 'long-break' ? longBreakEvery : done % longBreakEvery;
  return (
    <span aria-hidden className="mt-3 flex items-center gap-1.5">
      {Array.from({ length: longBreakEvery }, (_, index) => (
        <span
          key={index}
          className={cn(
            'size-2 rounded-full bg-muted transition-colors',
            index < inSet && 'bg-highlight',
            phase.name === 'focus' && index === inSet && 'ring-2 ring-highlight/60',
          )}
        />
      ))}
      <Coffee
        className={cn(
          'ml-0.5 size-3.5 text-muted-foreground',
          phase.name === 'long-break' && 'text-highlight',
        )}
      />
    </span>
  );
}

/** The running session and nothing else. */
export function FocusView({ session, offset, onMinimise, onFinished }: Readonly<FocusViewProps>) {
  const change = useSessionChange(session.id);
  const finish = useSessionChange(session.id, onFinished);
  // Saved apart from the buttons: leaving the note to press one must not disable it mid-press.
  const noteChange = useSessionChange(session.id);
  const noteId = useId();
  // Until something is typed here, the saved note shows, even if it arrives late.
  const [draft, setDraft] = useState<string | null>(null);
  const note = draft ?? session.reflection ?? '';
  const [discarding, setDiscarding] = useState(false);
  const paused = session.status === 'PAUSED';
  const { stream } = useRecording();
  const watching = stream !== null;
  const now = useTicker(isTicking(session));
  const elapsed = activeMs(segmentsOf(session), now + offset);
  const planned = session.plannedMinutes === null ? null : session.plannedMinutes * 60_000;
  const reading = readingOf(session, now + offset);
  const { phase } = reading;
  const resting = isResting(reading);
  const over = reading.kind === 'over';
  /** How much of the round, break or plan has gone, from 0 to 1. */
  const gone = goneOf(session, reading, elapsed);

  function saveNote() {
    if (draft === null || draft.trim() === (session.reflection ?? '')) return;
    noteChange.mutate({ action: 'note', reflection: draft });
  }

  // Also saved after a pause in typing, so a reload doesn't depend on leaving the box first.
  const saveTyped = useEffectEvent(saveNote);
  useEffect(() => {
    const timer = setTimeout(() => {
      saveTyped();
    }, 800);
    return () => {
      clearTimeout(timer);
    };
  }, [draft]);

  function minimise() {
    saveNote();
    onMinimise();
  }

  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) minimise();
      }}
    >
      <Dialog.Portal>
        <Dialog.Content
          aria-describedby={undefined}
          data-focus-view
          className="animate-calm-in fixed inset-0 z-50 flex flex-col overflow-y-auto bg-background pt-[max(0.75rem,env(safe-area-inset-top))] pr-[max(1rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))]"
          // What opened the view may be gone by now, so focus goes to the dock.
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            document.getElementById(dockButtonId)?.focus();
          }}
        >
          <Button
            variant="ghost"
            size="sm"
            className="self-end text-muted-foreground"
            onClick={minimise}
          >
            <Minimize2 aria-hidden />
            Minimise
          </Button>

          <div
            className={cn(
              'm-auto w-full py-4 text-center',
              watching
                ? 'grid max-w-[100rem] items-center gap-6 short:items-start md:landscape:grid-cols-[minmax(0,1fr)_20rem] lg:grid-cols-[minmax(0,1fr)_22rem]'
                : 'max-w-md',
            )}
          >
            {stream && <CameraPreview stream={stream} />}
            <div
              className={cn(
                'mx-auto flex w-full max-w-md flex-col items-center',
                watching ? 'gap-4' : 'gap-6 short:gap-4',
              )}
            >
              <div className="flex flex-col items-center gap-2">
                <Dialog.Title className="editorial text-4xl wrap-anywhere">
                  {session.title}
                </Dialog.Title>
                {session.goalTitle && (
                  <p className="flex items-center gap-2 text-sm text-muted-foreground">
                    <span
                      aria-hidden
                      className={cn(
                        'size-2.5 shrink-0 rounded-full',
                        session.goalColor ? goalColorClasses[session.goalColor] : 'bg-primary',
                      )}
                    />
                    <span className="wrap-anywhere">{session.goalTitle}</span>
                  </p>
                )}
              </div>

              <div className="flex flex-col items-center gap-1">
                <p
                  role="timer"
                  aria-label={
                    resting ? 'Break' : reading.kind === 'worked' ? 'Focused time' : 'Time left'
                  }
                  className={cn(
                    'text-6xl leading-none min-[22.5rem]:text-7xl font-medium tracking-[-0.045em] tabular-nums transition-colors',
                    !watching && 'sm:text-9xl short:text-7xl',
                    paused && !resting && 'text-muted-foreground',
                    over && 'text-highlight',
                  )}
                >
                  {timerText(reading)}
                </p>
                <p className="text-sm text-muted-foreground">
                  <span role="status">{stateText(reading, paused)}</span>
                  {phase && ` · round ${String(phase.round)} · ${formatDuration(elapsed)} focused`}
                  {session.timerMode === 'COUNTDOWN' &&
                    ` · ${formatDuration(elapsed)} of ${formatDuration(planned ?? 0)}`}
                  {reading.kind === 'worked' &&
                    planned !== null &&
                    ` · planned ${formatDuration(planned)} · ${
                      elapsed < planned
                        ? `${formatTimer(planned - elapsed)} left`
                        : `${formatTimer(elapsed - planned)} over`
                    }`}
                </p>
                {gone !== null && (
                  <span
                    aria-hidden
                    className="mt-2 h-1.5 w-56 overflow-hidden rounded-full bg-muted"
                  >
                    <span
                      className="block h-full rounded-full bg-primary transition-[width] duration-1000 ease-linear motion-reduce:transition-none"
                      style={{ width: `${String(Math.min(gone, 1) * 100)}%` }}
                    />
                  </span>
                )}
                {session.pomodoro && phase && (
                  <RoundMarks pomodoro={session.pomodoro} phase={phase} />
                )}
              </div>

              <div className="flex flex-wrap justify-center gap-2">
                <Button
                  autoFocus
                  // Going on is the thing to do once a break is over.
                  variant={resting && over ? 'primary' : 'outline'}
                  className="rounded-full px-6"
                  // A round that has just ended is still being closed.
                  disabled={change.isPending || (resting && !paused)}
                  onClick={() => {
                    change.mutate({ action: paused ? 'resume' : 'pause' });
                  }}
                >
                  {resting && !over ? (
                    <SkipForward aria-hidden />
                  ) : paused ? (
                    <Play aria-hidden />
                  ) : (
                    <Pause aria-hidden />
                  )}
                  {resting && phase
                    ? over
                      ? `Start round ${String(phase.round + 1)}`
                      : 'Skip break'
                    : paused
                      ? 'Resume'
                      : 'Pause'}
                </Button>
                <Button
                  variant={resting && over ? 'outline' : 'primary'}
                  className="rounded-full px-6"
                  disabled={finish.isPending}
                  onClick={() => {
                    finish.mutate({
                      action: 'complete',
                      reflection: note,
                      // A round left running past its end stops where the break began.
                      ...(phase &&
                        phase.name !== 'focus' &&
                        !paused && { endedAt: new Date(phase.startedAt).toISOString() }),
                    });
                  }}
                >
                  <Square aria-hidden />
                  Finish session
                </Button>
              </div>

              <CameraPanel
                recovering={finish.isPending}
                onRecover={(lastFrameAt) => {
                  const end = recoveryEnd(
                    segmentsOf(session),
                    lastFrameAt + offset,
                    Date.now() + offset,
                  );
                  finish.mutate({ action: 'recover', endedAt: new Date(end).toISOString() });
                }}
              />

              <div className="flex w-full max-w-md flex-col gap-1 text-left">
                <label htmlFor={noteId} className="text-sm text-muted-foreground">
                  Reflection note (optional)
                </label>
                <textarea
                  id={noteId}
                  rows={3}
                  maxLength={2000}
                  className={`w-full py-2 ${fieldClasses}`}
                  value={note}
                  onChange={(event) => {
                    setDraft(event.target.value);
                  }}
                  onBlur={saveNote}
                />
              </div>

              {(change.error ?? finish.error ?? noteChange.error) && (
                <p role="alert" className="text-sm">
                  {(change.error ?? finish.error ?? noteChange.error)?.message}
                </p>
              )}

              {discarding ? (
                <div className="flex flex-wrap items-center justify-center gap-2 text-sm">
                  <p>Discard this session? Its time won’t be kept.</p>
                  <Button
                    variant="outline"
                    size="sm"
                    autoFocus
                    disabled={change.isPending}
                    onClick={() => {
                      change.mutate({ action: 'discard' });
                    }}
                  >
                    Yes, discard
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setDiscarding(false);
                    }}
                  >
                    Keep it
                  </Button>
                </div>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-muted-foreground"
                  onClick={() => {
                    setDiscarding(true);
                  }}
                >
                  Discard session
                </Button>
              )}
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
