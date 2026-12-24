'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import type { Block, UpdateBlock } from '@/contracts/blocks';
import { canMoveDay } from '@/domain/schedule/recurrence';
import { BlockForm, changesTo, valuesOf, type BlockValues } from './block-form';
import { useCalendarChanges } from './changes';
import type { Scope } from './requests';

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
  const { add } = useCalendarChanges();
  return (
    <BlockForm
      initial={initial}
      repeatable
      onSubmit={(values) => {
        add(values);
        onDone(values);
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
  const { edit } = useCalendarChanges();
  // Edits to a repeating block, waiting to be told which days they apply to.
  const [edits, setEdits] = useState<UpdateBlock | null>(null);
  const repeating = block.seriesId !== null;
  const save = (changes: UpdateBlock, scope: Scope) => {
    edit(block, changes, scope);
    onDone();
  };

  return (
    <>
      {/* Kept mounted while the question shows, so nothing typed is lost. */}
      <div hidden={edits !== null}>
        <BlockForm
          initial={valuesOf(block)}
          repeatable={false}
          repeating={repeating}
          onSubmit={(values) => {
            const changes = changesTo(block, values);
            if (Object.keys(changes).length === 0) onDone();
            else if (repeating) setEdits(changes);
            else save(changes, 'day');
          }}
        />
      </div>
      {edits && (
        <ScopeChoice
          dayOnly={onlyThisDay(block, edits)}
          onChoose={(scope) => {
            save(edits, scope);
          }}
          onBack={() => {
            setEdits(null);
          }}
        />
      )}
    </>
  );
}

export function ScopeChoice({
  dayOnly = null,
  onChoose,
  onBack,
}: Readonly<{
  /** Why the change is for this event only, if it is. */
  dayOnly?: string | null;
  onChoose: (scope: Scope) => void;
  onBack: () => void;
}>) {
  return (
    <div role="group" aria-label="Apply to" className="flex flex-col gap-2">
      <p className="text-sm">This block repeats. {dayOnly ?? 'Which events should change?'}</p>
      <Button
        autoFocus
        onClick={() => {
          onChoose('day');
        }}
      >
        This event
      </Button>
      <Button
        variant="outline"
        disabled={dayOnly !== null}
        onClick={() => {
          onChoose('future');
        }}
      >
        This and following events
      </Button>
      <Button
        variant="outline"
        disabled={dayOnly !== null}
        onClick={() => {
          onChoose('all');
        }}
      >
        All events
      </Button>
      <Button variant="ghost" onClick={onBack}>
        Back
      </Button>
    </div>
  );
}
