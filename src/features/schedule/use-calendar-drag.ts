'use client';

import {
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type Active,
  type DragStartEvent,
} from '@dnd-kit/core';
import { useEffect, useRef, useState } from 'react';
import { z } from '@/contracts/zod';
import { blockSchema, type Block } from '@/contracts/blocks';
import { goalColors } from '@/domain/goals/goal';
import { addDays, daysBetween } from '@/domain/schedule/calendar';
import { defaultLength, placeAt, resizeTo } from '@/domain/schedule/grid';
import { dayMinutes } from '@/domain/schedule/layout';
import { fillOf } from './block-style';
import type { GridElements } from './grid-elements';
import type { Preview, Slot } from './time-grid';

const milestoneSchema = z.object({
  id: z.string(),
  title: z.string(),
  goalId: z.string(),
  goalColor: z.enum(goalColors),
});
/** A milestone on its way from the sidebar to the calendar. */
export type DraggedMilestone = z.infer<typeof milestoneSchema>;

const draggedSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('move'), block: blockSchema }),
  z.object({ type: z.literal('resize'), block: blockSchema }),
  z.object({ type: z.literal('milestone'), milestone: milestoneSchema }),
]);

type Dragged = z.infer<typeof draggedSchema>;

const draggedOf = (active: Active) => draggedSchema.safeParse(active.data.current).data;

/** The day and minute under the pointer. A `null` minute is the all-day row. */
function pointedAt(elements: GridElements, { x, y }: { x: number; y: number }) {
  // The month view has a cell for each day, with no times in it.
  for (const [date, cell] of elements.cells) {
    const box = cell.getBoundingClientRect();
    if (x >= box.left && x < box.right && y >= box.top && y < box.bottom) {
      return { date, minute: null, month: true };
    }
  }
  const scroller = elements.scroller?.getBoundingClientRect();
  if (!scroller || x < scroller.left || x > scroller.right) return null;
  if (y < scroller.top || y > scroller.bottom) return null;
  const pinned = elements.header?.getBoundingClientRect().bottom ?? scroller.top;

  for (const [date, column] of elements.columns) {
    const box = column.getBoundingClientRect();
    if (x >= box.left && x < box.right) {
      const minute = y < pinned ? null : ((y - box.top) / box.height) * dayMinutes;
      return { date, minute, month: false };
    }
  }
  return null;
}

const isSameSlot = (a: Slot | null, b: Slot | null) =>
  a === b ||
  (a !== null &&
    b !== null &&
    a.date === b.date &&
    a.startMinute === b.startMinute &&
    a.durationMin === b.durationMin);

type Options = {
  elements: GridElements;
  onMoved: (block: Block, slot: Slot) => void;
  onPlanned: (milestone: DraggedMilestone, slot: Slot) => void;
};

/** Turns dnd-kit drags of blocks into places on the calendar. */
export function useCalendarDrag({ elements, onMoved, onPlanned }: Options) {
  // A few pixels of movement, so that a click is still a click.
  // A finger has to rest on a block first, so that swiping across one still scrolls.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }),
  );
  const [dragged, setDragged] = useState<Dragged | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const pointer = useRef({ x: 0, y: 0 });
  /** How far down a moved block it was picked up, so it doesn't jump to the pointer. */
  const grabbedAt = useRef(0);
  /** Which day of a block covering several was picked up, counted from its first. */
  const grabbedDay = useRef(0);

  useEffect(() => {
    const track = (event: globalThis.PointerEvent) => {
      pointer.current = { x: event.clientX, y: event.clientY };
    };
    // In the capture phase, so the position is current when dnd-kit reports the move.
    const events = ['pointerdown', 'pointermove', 'pointerup'] as const;
    for (const name of events) window.addEventListener(name, track, true);
    // Touch screens stop sending pointer events once they treat a finger as scrolling.
    const trackTouch = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (touch) pointer.current = { x: touch.clientX, y: touch.clientY };
    };
    const touches = ['touchstart', 'touchmove'] as const;
    for (const name of touches) window.addEventListener(name, trackTouch, true);
    return () => {
      for (const name of events) window.removeEventListener(name, track, true);
      for (const name of touches) window.removeEventListener(name, trackTouch, true);
    };
  }, []);

  function slotFor(item: Dragged): Slot | null {
    const at = pointedAt(elements, pointer.current);
    if (item.type === 'resize') {
      const { date, startMinute } = item.block;
      if (startMinute === null || !at || at.minute === null) return null;
      return { date, ...resizeTo(startMinute, at.minute) };
    }
    if (!at) return null;
    if (item.type === 'milestone') {
      // The month and the all-day row have no times.
      return at.month || at.minute === null
        ? { date: at.date, startMinute: null, durationMin: null }
        : { date: at.date, ...placeAt(at.minute, defaultLength) };
    }
    const { block } = item;
    const date = addDays(at.date, -grabbedDay.current);
    const endDate = block.endDate && addDays(date, daysBetween(block.date, block.endDate));
    // Moving to another day of the month keeps the time.
    if (at.month) {
      const { startMinute, durationMin } = block;
      return { date, endDate, startMinute, durationMin };
    }
    if (at.minute === null) return { date, endDate, startMinute: null, durationMin: null };
    const length = block.durationMin ?? defaultLength;
    return { date: at.date, endDate: null, ...placeAt(at.minute - grabbedAt.current, length) };
  }

  function reset() {
    setDragged(null);
    setPreview(null);
  }

  return {
    preview,
    /** What to draw at the pointer while a milestone is not over the calendar yet. */
    carried: dragged?.type === 'milestone' && !preview ? dragged.milestone : null,
    sensors,
    onDragStart: ({ active, activatorEvent }: DragStartEvent) => {
      const item = draggedOf(active);
      if (!item) return;
      setDragged(item);
      grabbedAt.current = 0;
      grabbedDay.current = 0;
      if (item.type !== 'move') return;
      // A long press reports a touch, which carries no position of its own.
      const press = activatorEvent as globalThis.MouseEvent | TouchEvent;
      const at = pointedAt(
        elements,
        'clientX' in press ? { x: press.clientX, y: press.clientY } : pointer.current,
      );
      if (!at) return;
      const { startMinute, date } = item.block;
      if (at.minute !== null && startMinute !== null) grabbedAt.current = at.minute - startMinute;
      else grabbedDay.current = daysBetween(date, at.date);
    },
    onDragMove: () => {
      if (!dragged) return;
      const slot = slotFor(dragged);
      const look =
        dragged.type === 'milestone'
          ? {
              title: dragged.milestone.title,
              fill: fillOf({
                color: null,
                goalColor: dragged.milestone.goalColor,
                kind: 'TASK',
                completed: false,
              }),
            }
          : { title: dragged.block.title, fill: fillOf(dragged.block) };
      // Only when it reaches another place, to draw no more than needed.
      setPreview((shown) => (isSameSlot(shown, slot) ? shown : slot && { ...slot, ...look }));
    },
    onDragEnd: () => {
      const slot = dragged && slotFor(dragged);
      reset();
      if (!dragged || !slot) return;
      if (dragged.type === 'milestone') onPlanned(dragged.milestone, slot);
      else onMoved(dragged.block, slot);
    },
    onDragCancel: reset,
  };
}
