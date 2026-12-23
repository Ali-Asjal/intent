'use client';

import { DndContext, DragOverlay } from '@dnd-kit/core';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { Canvas } from '@/components/layout/canvas';
import { segmentedGroup, segmentedItem } from '@/components/layout/segmented';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import type { Block, UpdateBlock } from '@/contracts/blocks';
import { addDays, toLocalDate, weekOf, type LocalDate } from '@/domain/schedule/calendar';
import { defaultLength } from '@/domain/schedule/grid';
import { useBlockChange, useBlocks } from './api';
import { EditBlockDialog, NewBlockDialog, ScopeChoice } from './block-dialogs';
import { emptyValues, newBlock, type BlockValues } from './block-form';
import { untitled } from './block-style';
import { CalendarSidebar } from './calendar-sidebar';
import { dayFormat, rangeFormat, timeRange } from './format';
import { editRequest, toggleRequest, type BlockRequest } from './requests';
import { GridElements } from './grid-elements';
import { QuickAdd } from './quick-add';
import { TimeGrid, type Preview, type Slot } from './time-grid';
import { useCalendarDrag } from './use-calendar-drag';
import { useNow } from './use-now';

type View = 'day' | 'week';

const views: { value: View; label: string }[] = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
];

/** What has to change for `block` to be at `slot`. */
function moveChanges(block: Block, slot: Slot): UpdateBlock {
  const changes: UpdateBlock = {};
  if (slot.date !== block.date) changes.date = slot.date;
  if (slot.startMinute !== block.startMinute || slot.durationMin !== block.durationMin) {
    changes.startMinute = slot.startMinute;
    changes.durationMin = slot.durationMin;
  }
  return changes;
}

export function ScheduleScreen() {
  const now = useNow();
  const today = now && toLocalDate(now);
  const [view, setView] = useState<View>('day');
  // `null` follows today, including past midnight.
  const [selected, setSelected] = useState<LocalDate | null>(null);
  const [editing, setEditing] = useState<Block | null>(null);
  const [creating, setCreating] = useState<BlockValues | null>(null);
  /** A block being added from the grid, before it is saved. */
  const [quick, setQuick] = useState<BlockValues | null>(null);
  /** What had focus when quick add opened. */
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  /** A new position that is being chosen by keyboard, asked about or saved. */
  const [placed, setPlaced] = useState<{ block: Block; slot: Slot } | null>(null);
  const [asking, setAsking] = useState(false);
  const [elements] = useState(() => new GridElements());
  const change = useBlockChange();
  const dndId = useId();

  const date = selected ?? today;
  const week = date ? weekOf(date) : [];
  const days = view === 'day' ? (date ? [date] : []) : week;
  const unit = view === 'day' ? 'day' : 'week';
  const stepDays = view === 'day' ? 1 : 7;
  const showsToday = today !== null && days.includes(today);
  const blocks = useBlocks(days[0] ?? null, days.at(-1) ?? null);

  function save(request: BlockRequest) {
    change.mutate(request, {
      // The preview stays until the saved block has been fetched.
      onSettled: () => {
        setPlaced(null);
        setAsking(false);
      },
    });
  }

  function place(block: Block, slot: Slot) {
    const changes = moveChanges(block, slot);
    if (Object.keys(changes).length === 0) {
      setPlaced(null);
      return;
    }
    setPlaced({ block, slot });
    if (block.seriesId) setAsking(true);
    else save(editRequest(block, changes, 'day'));
  }

  const drag = useCalendarDrag({
    elements,
    onMoved: place,
    onScheduled(milestone, slot) {
      setPlaced(null);
      save({
        method: 'POST',
        path: '/blocks',
        body: newBlock({
          ...emptyValues(slot.date, slot.startMinute, slot.durationMin),
          title: milestone.title,
          kind: 'TASK',
          goalId: milestone.goalId,
          milestoneId: milestone.id,
        }),
      });
    },
  });

  const preview: Preview | null =
    drag.preview ??
    (placed && { ...placed.slot, title: placed.block.title }) ??
    (quick && { ...quick, title: quick.title || untitled });

  function move(by: number) {
    if (date) setSelected(addDays(date, by));
  }

  function startBlock(slot: Slot) {
    setOpener(document.activeElement instanceof HTMLElement ? document.activeElement : null);
    setQuick(emptyValues(slot.date, slot.startMinute, slot.durationMin));
  }

  return (
    <DndContext
      id={dndId}
      sensors={drag.sensors}
      onDragStart={drag.onDragStart}
      onDragMove={drag.onDragMove}
      onDragEnd={drag.onDragEnd}
      onDragCancel={drag.onDragCancel}
    >
      <AppShell
        workspace="calendar"
        toolbar={
          <>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Previous ${unit}`}
                onClick={() => {
                  move(-stepDays);
                }}
              >
                <ChevronLeft aria-hidden />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSelected(null);
                }}
              >
                Today
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Next ${unit}`}
                onClick={() => {
                  move(stepDays);
                }}
              >
                <ChevronRight aria-hidden />
              </Button>
            </div>

            {/* The Today button already says "Today", so the title shows only the date. */}
            <h1 aria-live="polite" className="text-base font-semibold sm:text-lg">
              <span className="sr-only">
                {view === 'day'
                  ? showsToday
                    ? 'Today'
                    : 'Day'
                  : showsToday
                    ? 'This week'
                    : 'Week'}{' '}
              </span>
              {date &&
                (view === 'day'
                  ? dayFormat.format(date)
                  : rangeFormat.range(week[0] ?? date, week[6] ?? date))}
            </h1>
          </>
        }
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              aria-label="New block"
              disabled={!date}
              onClick={() => {
                if (date) setCreating(emptyValues(date, 9 * 60, defaultLength));
              }}
            >
              <Plus aria-hidden />
              <span className="hidden lg:inline">New block</span>
            </Button>
            <div role="group" aria-label="View" className={segmentedGroup}>
              {views.map(({ value, label }) => (
                <Button
                  key={value}
                  variant="ghost"
                  size="sm"
                  aria-pressed={view === value}
                  className={segmentedItem(view === value)}
                  onClick={() => {
                    setView(value);
                  }}
                >
                  {label}
                </Button>
              ))}
            </div>
          </>
        }
        sidebar={<CalendarSidebar today={today} onSelectDate={setSelected} />}
      >
        <Canvas className="h-full min-h-0 pb-0">
          {(blocks.error ?? change.error) && (
            <p role="alert" className="border-b p-2 text-sm">
              {(blocks.error ?? change.error)?.message}
            </p>
          )}
          {now && today && (
            <TimeGrid
              days={days}
              today={today}
              nowMinute={now.getHours() * 60 + now.getMinutes()}
              blocks={blocks.data ?? []}
              preview={preview}
              elements={elements}
              onOpen={setEditing}
              onCreate={startBlock}
              onToggle={(block) => {
                save(toggleRequest(block));
              }}
              onAdjust={(block, slot) => {
                setPlaced({ block, slot });
              }}
              onCommit={() => {
                if (placed) place(placed.block, placed.slot);
              }}
              onCancel={() => {
                // A position that is being asked about or saved is no longer the keyboard's.
                if (!asking && !change.isPending) setPlaced(null);
              }}
            />
          )}
        </Canvas>
        <p role="status" className="sr-only">
          {placed &&
            `${placed.block.title}: ${dayFormat.format(placed.slot.date)}, ${timeRange(placed.slot.startMinute, placed.slot.durationMin)}`}
        </p>
      </AppShell>

      <DragOverlay dropAnimation={null}>
        {drag.dragged?.type === 'milestone' && !drag.preview && (
          <div className="rounded-md border bg-card px-2 py-1 text-sm shadow-lg">
            {drag.dragged.milestone.title}
          </div>
        )}
      </DragOverlay>

      {quick && (
        <QuickAdd
          key={`${quick.date}:${String(quick.startMinute)}:${String(quick.durationMin)}`}
          draft={quick}
          elements={elements}
          onChange={setQuick}
          onMore={() => {
            setCreating(quick);
            setQuick(null);
          }}
          onClose={(restoreFocus) => {
            setQuick(null);
            if (restoreFocus) opener?.focus();
          }}
        />
      )}

      <NewBlockDialog
        initial={creating}
        onClose={() => {
          setCreating(null);
        }}
      />
      <EditBlockDialog
        block={editing}
        onClose={() => {
          setEditing(null);
        }}
      />
      <Dialog
        open={asking}
        onOpenChange={(open) => {
          if (open) return;
          setAsking(false);
          setPlaced(null);
        }}
        title={placed?.block.title ?? 'Move block'}
      >
        {placed && (
          <ScopeChoice
            pending={change.isPending}
            onChoose={(scope) => {
              save(editRequest(placed.block, moveChanges(placed.block, placed.slot), scope));
            }}
            onBack={() => {
              setAsking(false);
              setPlaced(null);
            }}
          />
        )}
      </Dialog>
    </DndContext>
  );
}
