'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import type { Block, UpdateBlock } from '@/contracts/blocks';
import { canMoveDay } from '@/domain/schedule/recurrence';
import { StartButton } from '../sessions/start-button';
import { useBlockChange } from './api';
import { BlockForm, changesTo, newBlock, valuesOf, type BlockValues } from './block-form';
import {
  editRequest,
  removeRequest,
  toggleRequest,
  type BlockRequest,
  type Scope,
} from './requests';

/** Why a change to a repeat can only be made to one day of it, or `null` if it needn't be. */
export function onlyThisDay({ weekdays }: Block, changes: UpdateBlock): string | null {
  if (changes.date !== undefined && !canMoveDay(weekdays)) {
    return 'It repeats on several weekdays, so only this event can move to another day.';
  }
  if (changes.isImportant !== undefined) return 'Horizon is chosen for single days only.';
  return null;
}

// The forms are mounted each time a dialog opens, so they start from fresh values.

export function NewBlockDialog({
  initial,
  title = 'New block',
  onClose,
  onSaved,
}: Readonly<{
  initial: BlockValues | null;
  title?: string;
  onClose: () => void;
  onSaved?: (saved: BlockValues) => void;
}>) {
  return (
    <Dialog
      open={initial !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={title}
    >
      {initial && (
        <NewBlockForm
          initial={initial}
          onDone={(saved) => {
            onSaved?.(saved);
            onClose();
          }}
        />
      )}
    </Dialog>
  );
}

function NewBlockForm({
  initial,
  onDone,
}: {
  initial: BlockValues;
  onDone: (saved: BlockValues) => void;
}) {
  const change = useBlockChange();
  return (
    <BlockForm
      initial={initial}
      repeatable
      pending={change.isPending}
      error={change.error}
      onSubmit={(values) => {
        change.mutate(
          { method: 'POST', path: '/blocks', body: newBlock(values) },
          {
            onSuccess: () => {
              onDone(values);
            },
          },
        );
      }}
    />
  );
}

export function EditBlockDialog({
  block,
  onClose,
}: Readonly<{ block: Block | null; onClose: () => void }>) {
  return (
    <Dialog
      open={block !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={block?.title ?? 'Block'}
    >
      {block && <EditBlockForm block={block} onDone={onClose} />}
    </Dialog>
  );
}

function EditBlockForm({ block, onDone }: { block: Block; onDone: () => void }) {
  const change = useBlockChange();
  // Edits to a repeating block, waiting to be told which days they apply to.
  const [edits, setEdits] = useState<UpdateBlock | null>(null);
  const repeating = block.seriesId !== null;
  const run = (request: BlockRequest) => {
    change.mutate(request, { onSuccess: onDone });
  };

  return (
    <div className="flex flex-col gap-3">
      <StartButton
        size="sm"
        className="self-start"
        // An unchanged day of a repeat has no block of its own yet.
        sessionOn={
          block.seriesId && block.occurrenceDate && block.id === block.seriesId
            ? { occurrence: { seriesId: block.seriesId, date: block.occurrenceDate } }
            : { timeBlockId: block.id }
        }
        onStarted={onDone}
      >
        Start session
      </StartButton>
      {block.kind === 'TASK' && (
        <Button
          variant="outline"
          size="sm"
          className="self-start"
          disabled={change.isPending}
          onClick={() => {
            run(toggleRequest(block));
          }}
        >
          {block.completed ? 'Mark not done' : 'Mark complete'}
        </Button>
      )}
      {/* Kept mounted while the question shows, so nothing typed is lost. */}
      <div hidden={edits !== null}>
        <BlockForm
          initial={valuesOf(block)}
          repeatable={false}
          repeating={repeating}
          pending={change.isPending}
          error={change.error}
          onSubmit={(values) => {
            const changes = changesTo(block, values);
            if (Object.keys(changes).length === 0) onDone();
            else if (repeating) setEdits(changes);
            else run(editRequest(block, changes, 'day'));
          }}
        />
      </div>
      {edits ? (
        <ScopeChoice
          pending={change.isPending}
          dayOnly={onlyThisDay(block, edits)}
          onChoose={(scope) => {
            run(editRequest(block, edits, scope));
          }}
          onBack={() => {
            setEdits(null);
          }}
          error={change.error}
        />
      ) : (
        <div className="flex flex-wrap justify-end gap-2 border-t pt-3">
          {(repeating
            ? ([
                ['day', 'Delete this event'],
                ['future', 'Delete this and following events'],
                ['all', 'Delete all events'],
              ] as const)
            : ([['day', 'Delete']] as const)
          ).map(([scope, label]) => (
            <Button
              key={scope}
              variant="outline"
              size="sm"
              disabled={change.isPending}
              onClick={() => {
                run(removeRequest(block, scope));
              }}
            >
              {label}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

export function ScopeChoice({
  pending,
  dayOnly = null,
  error,
  onChoose,
  onBack,
}: Readonly<{
  pending: boolean;
  /** Why the change is for this event only, if it is. */
  dayOnly?: string | null;
  error?: Error | null;
  onChoose: (scope: Scope) => void;
  onBack: () => void;
}>) {
  return (
    <div role="group" aria-label="Apply to" className="flex flex-col gap-2">
      <p className="text-sm">This block repeats. {dayOnly ?? 'Which events should change?'}</p>
      <Button
        autoFocus
        disabled={pending}
        onClick={() => {
          onChoose('day');
        }}
      >
        This event
      </Button>
      <Button
        variant="outline"
        disabled={pending || dayOnly !== null}
        onClick={() => {
          onChoose('future');
        }}
      >
        This and following events
      </Button>
      <Button
        variant="outline"
        disabled={pending || dayOnly !== null}
        onClick={() => {
          onChoose('all');
        }}
      >
        All events
      </Button>
      <Button variant="ghost" disabled={pending} onClick={onBack}>
        Back
      </Button>
      {error && (
        <p role="alert" className="text-sm">
          {error.message}
        </p>
      )}
    </div>
  );
}
