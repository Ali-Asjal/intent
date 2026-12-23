'use client';

import { DndContext } from '@dnd-kit/core';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useId, useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { Canvas } from '@/components/layout/canvas';
import { useStoredChoice, useStoredSet } from '@/components/layout/browser-state';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import type { Block, UpdateBlock } from '@/contracts/blocks';
import {
  addDays,
  addMonths,
  monthGrid,
  toLocalDate,
  weekOf,
  type LocalDate,
} from '@/domain/schedule/calendar';
import { defaultLength } from '@/domain/schedule/grid';
import { useGoals } from '../goals/api';
import { useSessions } from '../sessions/api';
import { useShowSessions } from '../settings/preferences';
import { calendarEntries } from '../sessions/calendar-entries';
import { SessionDialog } from '../sessions/session-dialog';
import { useBlocks } from './api';
import { BlockDetails } from './block-details';
import { EditBlockDialog, NewBlockDialog, onlyThisDay, ScopeChoice } from './block-dialogs';
import { emptyValues, type BlockValues } from './block-form';
import { fillOf, untitled, type CalendarBlock } from './block-style';
import { CalendarSidebar, goalKey, kindKey } from './calendar-sidebar';
import {
  dayFormat,
  daySpan,
  monthFormat,
  nextHour,
  rangeFormat,
  shortRangeFormat,
  timeRange,
} from './format';
import { useCalendarChanges } from './changes';
import { keyOf } from './requests';
import { GridElements } from './grid-elements';
import { QuickAdd } from './quick-add';
import { scrollFor, TimeGrid, type Preview, type Slot } from './time-grid';
import { useCalendarDrag } from './use-calendar-drag';
import { useNow } from './use-now';
import { MonthView } from './month-view';
import { ViewPicker, views, type View } from './view-picker';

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
  const [view, setView] = useStoredChoice<View>(
    'intent:view',
    views.map((one) => one.value),
    'day',
  );
  // `null` follows today, including past midnight.
  const [selected, setSelected] = useState<LocalDate | null>(null);
  const [editing, setEditing] = useState<Block | null>(null);
  const [creating, setCreating] = useState<BlockValues | null>(null);
  /** The block whose card is open, and its place on screen. */
  const [details, setDetails] = useState<{ key: string; anchor: HTMLElement } | null>(null);
  /** The session being looked at. */
  const [viewing, setViewing] = useState<string | null>(null);
  /** A block being added from the grid, before it is saved. */
  const [quick, setQuick] = useState<BlockValues | null>(null);
  /** What had focus when quick add opened. */
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  /** A new position that is being chosen by keyboard or asked about. */
  const [placed, setPlaced] = useState<{ block: Block; slot: Slot } | null>(null);
  const [asking, setAsking] = useState(false);
  const [elements] = useState(() => new GridElements());
  const { move: moveBlock, toggle } = useCalendarChanges();
  const goals = useGoals();
  const dndId = useId();

  const date = selected ?? today;
  const week = date ? weekOf(date) : [];
  const days = !date ? [] : view === 'day' ? [date] : view === 'week' ? week : monthGrid(date);
  const showsToday =
    today !== null &&
    (view === 'month' ? date?.slice(0, 7) === today.slice(0, 7) : days.includes(today));
  const { blocks, isPending, error } = useBlocks(date);
  // The same weeks as the blocks, so changing view asks for nothing new.
  const firstDay = date && monthGrid(date)[0];
  // A day more, for work done in a time zone where the first day began earlier.
  const sessions = useSessions(
    firstDay ? new Date(`${addDays(firstDay, -1)}T00:00:00`).toISOString() : null,
  );
  const sessionNow = (now?.getTime() ?? 0) + (sessions.data?.offset ?? 0);
  const [showSessions] = useShowSessions();
  const shownSessions = showSessions ? (sessions.data?.sessions ?? []) : [];
  const recorded = calendarEntries(shownSessions, sessionNow).filter((entry) =>
    days.includes(entry.date),
  );
  const [hidden, toggleHidden] = useStoredSet('intent:hidden');
  const visible = [...blocks, ...recorded].filter(
    (block) =>
      !hidden.has(kindKey(block.kind)) && !(block.goalId && hidden.has(goalKey(block.goalId))),
  );

  function place(block: Block, slot: Slot) {
    const changes = moveChanges(block, slot);
    if (Object.keys(changes).length === 0) {
      setPlaced(null);
      return;
    }
    if (block.seriesId) {
      setPlaced({ block, slot });
      setAsking(true);
    } else {
      setPlaced(null);
      moveBlock(block, changes, 'day');
    }
  }

  const drag = useCalendarDrag({ elements, onMoved: place });

  const preview: Preview | null =
    drag.preview ??
    (placed && {
      ...placed.slot,
      title: placed.block.title,
      fill: fillOf({ ...placed.block, completed: false }),
    }) ??
    (quick && {
      ...quick,
      title: quick.title || untitled,
      fill: fillOf({
        ...quick,
        goalColor: goals.data?.find((goal) => goal.id === quick.goalId)?.color ?? null,
        completed: false,
      }),
    });
  const detailed = details && (blocks.find((block) => keyOf(block) === details.key) ?? null);
  const busy = quick !== null || detailed !== null;

  function move(by: 1 | -1) {
    if (!date) return;
    if (view === 'month') setSelected(addMonths(date, by));
    else setSelected(addDays(date, view === 'week' ? by * 7 : by));
  }

  // A new block in a calendar that is switched off would seem not to have saved.
  function show({ kind, goalId }: BlockValues) {
    for (const key of [kindKey(kind), ...(goalId ? [goalKey(goalId)] : [])]) {
      if (hidden.has(key)) toggleHidden(key);
    }
  }

  function open(block: CalendarBlock, anchor: HTMLElement) {
    if (block.sessionId) setViewing(block.sessionId);
    // Pressing the same block again closes its card.
    else if (details?.key === keyOf(block)) setDetails(null);
    else setDetails({ key: keyOf(block), anchor });
  }

  function showDay(day: LocalDate) {
    setSelected(day);
    setView('day');
  }

  function startBlock(slot: Slot) {
    setOpener(document.activeElement instanceof HTMLElement ? document.activeElement : null);
    setQuick(emptyValues(slot.date, slot.startMinute, slot.durationMin, slot.endDate));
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
                aria-label={`Previous ${view}`}
                onClick={() => {
                  move(-1);
                }}
              >
                <ChevronLeft aria-hidden />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSelected(null);
                  if (now) elements.scrollTo(scrollFor(now.getHours() * 60 + now.getMinutes()));
                }}
              >
                Today
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Next ${view}`}
                onClick={() => {
                  move(1);
                }}
              >
                <ChevronRight aria-hidden />
              </Button>
            </div>

            {/* The Today button already says "Today", so the title shows only the date. */}
            <h1 aria-live="polite" className="text-base font-semibold sm:text-lg">
              <span className="sr-only">
                {showsToday
                  ? { day: 'Today', week: 'This week', month: 'This month' }[view]
                  : { day: 'Day', week: 'Week', month: 'Month' }[view]}{' '}
              </span>
              {date &&
                (view === 'day' ? (
                  dayFormat.format(date)
                ) : view === 'week' ? (
                  <>
                    <span className="max-sm:hidden">
                      {rangeFormat.range(week[0] ?? date, week[6] ?? date)}
                    </span>
                    <span className="sm:hidden">
                      {shortRangeFormat.range(week[0] ?? date, week[6] ?? date)}
                    </span>
                  </>
                ) : (
                  monthFormat.format(date)
                ))}
            </h1>
          </>
        }
        actions={<ViewPicker view={view} onChange={setView} />}
        sidebar={
          <CalendarSidebar
            today={today}
            selected={date}
            onSelectDate={setSelected}
            onNew={() => {
              if (date && now) setCreating(emptyValues(date, nextHour(now), defaultLength));
            }}
            hidden={hidden}
            onToggle={toggleHidden}
          />
        }
      >
        <Canvas className="relative h-full min-h-0 pb-0">
          {error && (
            <p role="alert" className="border-b p-2 text-sm">
              {error.message}
            </p>
          )}
          {isPending && (
            <p
              role="status"
              className="animate-late-in pointer-events-none absolute top-28 left-1/2 z-30 -translate-x-1/2 rounded-full border bg-raised px-3 py-1 text-sm text-muted-foreground shadow-lg"
            >
              Loading…
            </p>
          )}
          {now && today && view === 'month' && date && (
            <MonthView
              days={days}
              month={date}
              today={today}
              blocks={visible}
              preview={preview}
              elements={elements}
              busy={busy}
              onOpen={open}
              onCreate={startBlock}
              onShowDay={showDay}
            />
          )}
          {now && today && view !== 'month' && (
            <TimeGrid
              days={days}
              today={today}
              nowMinute={now.getHours() * 60 + now.getMinutes()}
              blocks={visible}
              preview={preview}
              elements={elements}
              busy={busy}
              onOpen={open}
              onCreate={startBlock}
              onShowDay={showDay}
              onToggle={toggle}
              onAdjust={(block, slot) => {
                setPlaced({ block, slot });
              }}
              onCommit={() => {
                if (placed) place(placed.block, placed.slot);
              }}
              onCancel={() => {
                // A position that is being asked about is no longer the keyboard's.
                if (!asking) setPlaced(null);
              }}
            />
          )}
        </Canvas>
        <p role="status" className="sr-only">
          {placed &&
            `${placed.block.title}: ${daySpan(placed.slot.date, placed.slot.endDate)}, ${timeRange(placed.slot.startMinute, placed.slot.durationMin)}`}
        </p>
      </AppShell>

      {quick && (
        <QuickAdd
          key={`${quick.date}:${String(quick.endDate)}:${String(quick.startMinute)}:${String(quick.durationMin)}`}
          draft={quick}
          elements={elements}
          onChange={setQuick}
          onSaved={show}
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
        onSaved={show}
        initial={creating}
        onClose={() => {
          setCreating(null);
        }}
      />
      <SessionDialog
        session={sessions.data?.sessions.find((session) => session.id === viewing) ?? null}
        now={sessionNow}
        onClose={() => {
          setViewing(null);
        }}
      />
      {details && detailed && (
        <BlockDetails
          key={details.key}
          block={detailed}
          anchor={details.anchor}
          onEdit={() => {
            setDetails(null);
            setEditing(detailed);
          }}
          onClose={() => {
            setDetails(null);
          }}
        />
      )}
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
            dayOnly={onlyThisDay(placed.block, moveChanges(placed.block, placed.slot))}
            onChoose={(scope) => {
              moveBlock(placed.block, moveChanges(placed.block, placed.slot), scope);
              setAsking(false);
              setPlaced(null);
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
