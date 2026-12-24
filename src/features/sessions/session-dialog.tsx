'use client';

import { Copy } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Session, UpdateSession } from '@/contracts/sessions';
import { isLive } from '@/domain/sessions/session';
import { activeMs, formatDuration } from '@/domain/sessions/time';
import { coversDay } from '@/domain/schedule/spans';
import { clockAt } from '@/domain/sessions/time-zone';
import { useGoals } from '../goals/api';
import { DeleteButton } from '../goals/controls';
import { TagField } from '../goals/tag-field';
import { useBlocks } from '../schedule/api';
import { keyOf } from '../schedule/requests';
import { linkTo } from '../schedule/session-on-block';
import { useTimeFormat } from '../settings/use-clock';
import { segmentsOf, useSessionEdit } from './api';
import { formatStart } from './format';
import { StartButton } from './start-button';

type SessionDialogProps = { session: Session | null; now: number; onClose: () => void };

/** A session from the history or the calendar, and what can be done with it. */
export function SessionDialog({ session, now, onClose }: Readonly<SessionDialogProps>) {
  return (
    <Dialog
      open={session !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={session?.title ?? 'Session'}
    >
      {session && <SessionForm key={session.id} session={session} now={now} onClose={onClose} />}
    </Dialog>
  );
}

function SessionForm({
  session,
  now,
  onClose,
}: {
  session: Session;
  now: number;
  onClose: () => void;
}) {
  const titleId = useId();
  const goalId = useId();
  const noteId = useId();
  const goals = useGoals();
  const edit = useSessionEdit(session.id);
  const [title, setTitle] = useState(session.title);
  const [goal, setGoal] = useState(session.goalId ?? '');
  // A goal's tag is changed on the goal.
  const ownTag = session.goalId === null ? session.tag : null;
  const [tag, setTag] = useState(ownTag);
  const [note, setNote] = useState(session.reflection ?? '');
  const blockId = useId();
  const { date } = clockAt(Date.parse(session.startedAt), session.timeZone ?? undefined);
  const { blocks } = useBlocks(date);
  const sameDay = blocks.filter((one) => coversDay(one, date));
  // One that isn't among them, such as a block since moved, stays as it is.
  const [blockKey, setBlockKey] = useState<string | null>(null);
  const current = sameDay.find((one) => one.id === session.timeBlockId);
  const chosenKey = blockKey ?? (current ? keyOf(current) : '');
  const [copied, setCopied] = useState(false);
  const live = isLive(session.status);
  const focused = formatDuration(activeMs(segmentsOf(session), now));
  const { clock, timeRange } = useTimeFormat();
  const started = formatStart(session, clock);

  function save() {
    // Only what changed, so a session keeps its milestone unless its goal moves.
    const changes: UpdateSession = {};
    if (title.trim() !== session.title) changes.title = title;
    if (goal !== (session.goalId ?? '')) changes.goalId = goal || null;
    if (!goal && tag !== ownTag) changes.tag = tag;
    if (note.trim() !== (session.reflection ?? '')) changes.reflection = note;
    if (blockKey !== null && blockKey !== (current ? keyOf(current) : '')) {
      const chosen = sameDay.find((one) => keyOf(one) === blockKey);
      const { timeBlockId, occurrence } = chosen ? linkTo(chosen) : { timeBlockId: null };
      if (occurrence) changes.occurrence = occurrence;
      else changes.timeBlockId = timeBlockId ?? null;
    }
    if (Object.keys(changes).length === 0) onClose();
    else edit.mutate(changes, { onSuccess: onClose });
  }

  function copy() {
    const about = session.goalTitle ? ` (${session.goalTitle})` : '';
    void navigator.clipboard
      .writeText(`${session.title}${about}: ${focused} focused, ${started}`)
      .then(() => {
        setCopied(true);
      });
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        {started} · {focused} focused{live && ', still going'}
      </p>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <div className="flex flex-col gap-1">
          <Label htmlFor={titleId}>Title</Label>
          <Input
            id={titleId}
            required
            maxLength={120}
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
            }}
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor={goalId}>Goal</Label>
          <select
            id={goalId}
            className="h-9 rounded-md border border-input bg-card px-2 text-sm pointer-coarse:h-11 pointer-coarse:text-base"
            value={goal}
            onChange={(event) => {
              setGoal(event.target.value);
            }}
          >
            <option value="">No goal</option>
            {goals.data?.map((one) => (
              <option key={one.id} value={one.id}>
                {one.title}
              </option>
            ))}
          </select>
        </div>
        {!goal && <TagField value={tag} onChange={setTag} />}
        {sameDay.length > 0 && (
          <div className="flex flex-col gap-1">
            <Label htmlFor={blockId}>Planned block</Label>
            <select
              id={blockId}
              className="h-9 rounded-md border border-input bg-card px-2 text-sm pointer-coarse:h-11 pointer-coarse:text-base"
              value={chosenKey}
              onChange={(event) => {
                setBlockKey(event.target.value);
              }}
            >
              <option value="">None</option>
              {sameDay.map((one) => (
                <option key={keyOf(one)} value={keyOf(one)}>
                  {one.title}, {timeRange(one.startMinute, one.durationMin)}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="flex flex-col gap-1">
          <Label htmlFor={noteId}>Note</Label>
          <textarea
            id={noteId}
            rows={3}
            maxLength={2000}
            className="rounded-md border border-input bg-card px-3 py-2 text-sm pointer-coarse:text-base"
            value={note}
            onChange={(event) => {
              setNote(event.target.value);
            }}
          />
        </div>
        {edit.error && (
          <p role="alert" className="text-sm">
            {edit.error.message}
          </p>
        )}
        <Button type="submit" disabled={edit.isPending}>
          Save changes
        </Button>
      </form>
      <div className="flex flex-wrap items-center gap-2 border-t pt-3">
        {!live && (
          <StartButton
            variant="outline"
            size="sm"
            sessionOn={{
              title: session.title,
              goalId: session.goalId,
              milestoneId: session.milestoneId,
              tag: ownTag,
            }}
            onStarted={onClose}
          >
            Start again
          </StartButton>
        )}
        <Button variant="outline" size="sm" onClick={copy}>
          <Copy aria-hidden />
          Copy summary
        </Button>
        <span role="status" className="text-sm text-muted-foreground">
          {copied && 'Copied'}
        </span>
        {!live && (
          <div className="ml-auto">
            <DeleteButton
              name={session.title}
              question="Delete this session and its time for good?"
              onDelete={() => {
                edit.mutate(null, { onSuccess: onClose });
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
