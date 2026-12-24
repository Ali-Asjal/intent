'use client';

import { useEffect, useEffectEvent, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { fieldClasses } from '@/components/ui/field';
import { Label } from '@/components/ui/label';
import type { Session } from '@/contracts/sessions';
import { roundsDone } from '@/domain/sessions/pomodoro';
import { activeMs, formatDuration } from '@/domain/sessions/time';
import { useGoalChange, useGoals } from '../goals/api';
import { JobStatus } from '../timelapse/job-status';
import { segmentsOf, useSessionChange } from './api';
import { dockButtonId } from './session-provider';

type WrapUpProps = { session: Session | null; onClose: () => void };

/** A look back at a session that has just finished: how it went, and whether it got there. */
export function WrapUp({ session, onClose }: Readonly<WrapUpProps>) {
  return (
    <Dialog
      open={session !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Session finished"
      // What started it may be gone, so focus goes to the dock.
      returnFocusTo={dockButtonId}
    >
      {session && <WrapUpForm key={session.id} session={session} onClose={onClose} />}
    </Dialog>
  );
}

function WrapUpForm({ session, onClose }: { session: Session; onClose: () => void }) {
  const noteId = useId();
  const noteChange = useSessionChange(session.id);
  const goals = useGoals();
  const goalChange = useGoalChange();
  const [note, setNote] = useState(session.reflection ?? '');
  const [saved, setSaved] = useState(note);
  const [reached, setReached] = useState(false);
  const milestone = goals.data
    ?.flatMap((goal) => goal.milestones)
    .find((one) => one.id === session.milestoneId);
  const focused = activeMs(segmentsOf(session), 0);

  function saveNote() {
    if (note.trim() === saved.trim()) return;
    setSaved(note);
    noteChange.mutate({ action: 'note', reflection: note });
  }

  // Also after a pause in typing, so closing in any way keeps it.
  const saveTyped = useEffectEvent(saveNote);
  useEffect(() => {
    const timer = setTimeout(() => {
      saveTyped();
    }, 800);
    return () => {
      clearTimeout(timer);
    };
  }, [note]);

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        saveNote();
        if (reached && milestone) {
          goalChange.mutate({
            method: 'PATCH',
            path: `/milestones/${milestone.id}`,
            body: { completed: true },
          });
        }
        onClose();
      }}
    >
      <div>
        <p className="text-5xl font-semibold tracking-[-0.04em]">{formatDuration(focused)}</p>
        <p className="text-sm wrap-anywhere text-muted-foreground">
          {session.plannedMinutes !== null &&
            `of ${formatDuration(session.plannedMinutes * 60_000)} planned · `}
          {session.pomodoro &&
            `${roundsText(roundsDone(segmentsOf(session), session.pomodoro, 0))} · `}
          {session.title}
        </p>
      </div>
      <JobStatus sessionId={session.id} />
      {milestone?.completedAt === null && (
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 size-4"
            checked={reached}
            onChange={(event) => {
              setReached(event.target.checked);
            }}
          />
          <span className="wrap-anywhere">Mark “{milestone.title}” complete</span>
        </label>
      )}
      <div className="flex flex-col gap-1">
        <Label htmlFor={noteId}>How did it go? (optional)</Label>
        <textarea
          id={noteId}
          rows={3}
          maxLength={2000}
          className={`py-2 ${fieldClasses}`}
          value={note}
          onChange={(event) => {
            setNote(event.target.value);
          }}
          onBlur={saveNote}
        />
      </div>
      <Button type="submit" autoFocus className="self-end">
        Done
      </Button>
    </form>
  );
}

const roundsText = (rounds: number) => `${String(rounds)} ${rounds === 1 ? 'round' : 'rounds'}`;
