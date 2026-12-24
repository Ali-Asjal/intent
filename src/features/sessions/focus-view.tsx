'use client';

import { Minimize2, Pause, Play, Square } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useEffect, useEffectEvent, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import type { Session } from '@/contracts/sessions';
import { recoveryEnd } from '@/domain/capture/capture';
import { activeMs, formatDuration, formatTimer } from '@/domain/sessions/time';
import { goalColorClasses } from '../goals/colors';
import { CameraPanel, CameraPreview } from '../recording/camera-panel';
import { useRecording } from '../recording/context';
import { segmentsOf, useSessionChange } from './api';
import { dockButtonId } from './session-provider';
import { useTicker } from './use-ticker';

type FocusViewProps = {
  session: Session;
  /** How far the browser's clock is behind the server's. */
  offset: number;
  onMinimise: () => void;
  onFinished: (session: Session) => void;
};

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
  const now = useTicker(!paused);
  const elapsed = activeMs(segmentsOf(session), now + offset);
  const planned = session.plannedMinutes === null ? null : session.plannedMinutes * 60_000;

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
          className="animate-calm-in fixed inset-0 z-50 flex flex-col overflow-y-auto bg-background px-4 py-3"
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
                ? 'grid max-w-[100rem] items-center gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]'
                : 'max-w-md',
            )}
          >
            {stream && <CameraPreview stream={stream} />}
            <div
              className={cn(
                'mx-auto flex w-full max-w-md flex-col items-center',
                watching ? 'gap-4' : 'gap-6',
              )}
            >
              <div className="flex flex-col items-center gap-2">
                <Dialog.Title className="font-display text-3xl font-semibold wrap-anywhere">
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
                  aria-label="Focused time"
                  className={cn(
                    'font-display text-7xl tabular-nums',
                    !watching && 'sm:text-9xl',
                    paused && 'text-muted-foreground',
                  )}
                >
                  {formatTimer(elapsed)}
                </p>
                <p className="text-sm text-muted-foreground">
                  <span role="status">{paused ? 'Paused' : 'Focusing'}</span>
                  {planned !== null &&
                    ` · planned ${formatDuration(planned)} · ${
                      elapsed < planned
                        ? `${formatTimer(planned - elapsed)} left`
                        : `${formatTimer(elapsed - planned)} over`
                    }`}
                </p>
                {planned !== null && (
                  <span
                    aria-hidden
                    className="mt-2 h-1.5 w-56 overflow-hidden rounded-full bg-muted"
                  >
                    <span
                      className="block h-full bg-primary"
                      style={{ width: `${String(Math.min(elapsed / planned, 1) * 100)}%` }}
                    />
                  </span>
                )}
              </div>

              <div className="flex flex-wrap justify-center gap-2">
                <Button
                  autoFocus
                  variant="outline"
                  className="rounded-full px-6"
                  disabled={change.isPending}
                  onClick={() => {
                    change.mutate({ action: paused ? 'resume' : 'pause' });
                  }}
                >
                  {paused ? <Play aria-hidden /> : <Pause aria-hidden />}
                  {paused ? 'Resume' : 'Pause'}
                </Button>
                <Button
                  className="rounded-full px-6"
                  disabled={finish.isPending}
                  onClick={() => {
                    finish.mutate({ action: 'complete', reflection: note });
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
                  className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm"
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
