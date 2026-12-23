'use client';

import {
  PointerSensor,
  useSensor,
  useSensors,
  type Active,
  type DragStartEvent,
} from '@dnd-kit/core';
import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { blockSchema, type Block } from '@/contracts/blocks';
import { defaultLength, placeAt, resizeTo, step } from '@/domain/schedule/grid';
import { dayMinutes } from '@/domain/schedule/layout';
import type { GridElements } from './grid-elements';
import type { Preview, Slot } from './time-grid';

const draggedSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('move'), block: blockSchema }),
  z.object({ type: z.literal('resize'), block: blockSchema }),
  z.object({
    type: z.literal('milestone'),
    milestone: z.object({ id: z.string(), title: z.string(), goalId: z.string() }),
  }),
]);

export type Dragged = z.infer<typeof draggedSchema>;

const draggedOf = (active: Active) => draggedSchema.safeParse(active.data.current).data;

/** The day and minute under the pointer. A `null` minute is the all-day row. */
function pointedAt(elements: GridElements, { x, y }: { x: number; y: number }) {
  const scroller = elements.scroller?.getBoundingClientRect();
  if (!scroller || x < scroller.left || x > scroller.right) return null;
  if (y < scroller.top || y > scroller.bottom) return null;
  const pinned = elements.header?.getBoundingClientRect().bottom ?? scroller.top;

  for (const [date, column] of elements.columns) {
    const box = column.getBoundingClientRect();
    if (x >= box.left && x < box.right) {
      return { date, minute: y < pinned ? null : ((y - box.top) / box.height) * dayMinutes };
    }
  }
  return null;
}

type Options = {
  elements: GridElements;
  onMoved: (block: Block, slot: Slot) => void;
  onScheduled: (milestone: { id: string; title: string; goalId: string }, slot: Slot) => void;
};

/** Turns dnd-kit drags of blocks and milestones into places on the calendar. */
export function useCalendarDrag({ elements, onMoved, onScheduled }: Options) {
  // A few pixels of movement, so that a click is still a click.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
  const [dragged, setDragged] = useState<Dragged | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const pointer = useRef({ x: 0, y: 0 });
  /** How far down a moved block it was picked up, so it doesn't jump to the pointer. */
  const grabbedAt = useRef(0);

  useEffect(() => {
    const track = (event: globalThis.PointerEvent) => {
      pointer.current = { x: event.clientX, y: event.clientY };
    };
    // In the capture phase, so the position is current when dnd-kit reports the move.
    const events = ['pointerdown', 'pointermove', 'pointerup'] as const;
    for (const name of events) window.addEventListener(name, track, true);
    return () => {
      for (const name of events) window.removeEventListener(name, track, true);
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
    if (at.minute === null) return { date: at.date, startMinute: null, durationMin: null };
    if (item.type === 'milestone') {
      const start = Math.floor(at.minute / step) * step;
      return { date: at.date, ...placeAt(start, defaultLength) };
    }
    const length = item.block.durationMin ?? defaultLength;
    return { date: at.date, ...placeAt(at.minute - grabbedAt.current, length) };
  }

  const titleOf = (item: Dragged) =>
    item.type === 'milestone' ? item.milestone.title : item.block.title;

  function reset() {
    setDragged(null);
    setPreview(null);
  }

  return {
    dragged,
    preview,
    sensors,
    onDragStart: ({ active, activatorEvent }: DragStartEvent) => {
      const item = draggedOf(active);
      if (!item) return;
      setDragged(item);
      grabbedAt.current = 0;
      if (item.type === 'move' && item.block.startMinute !== null) {
        const press = activatorEvent as globalThis.PointerEvent;
        const at = pointedAt(elements, { x: press.clientX, y: press.clientY });
        if (at?.minute != null) grabbedAt.current = at.minute - item.block.startMinute;
      }
    },
    onDragMove: () => {
      if (!dragged) return;
      const slot = slotFor(dragged);
      setPreview(slot && { ...slot, title: titleOf(dragged) });
    },
    onDragEnd: () => {
      const slot = dragged && slotFor(dragged);
      reset();
      if (!dragged || !slot) return;
      if (dragged.type === 'milestone') onScheduled(dragged.milestone, slot);
      else onMoved(dragged.block, slot);
    },
    onDragCancel: reset,
  };
}
