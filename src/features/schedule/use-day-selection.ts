'use client';

import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import type { LocalDate } from '@/domain/schedule/calendar';

type Range = { from: LocalDate; to: LocalDate };

const inOrder = ({ from, to }: Range): [LocalDate, LocalDate] =>
  from <= to ? [from, to] : [to, from];

/** Dragging with a mouse or pen across a row or month of day cells. */
export function useDaySelection(
  cells: ReadonlyMap<LocalDate, HTMLElement>,
  /** A card is open, so a press only closes it. */
  busy: boolean,
  onSelect: (first: LocalDate, last: LocalDate) => void,
) {
  const [range, setRange] = useState<Range | null>(null);
  // The same as `range`, but current even before the next render.
  const current = useRef<Range | null>(null);
  const selecting = range !== null;

  function update(next: Range | null) {
    current.current = next;
    setRange(next);
  }

  function dayAt({ clientX, clientY }: globalThis.PointerEvent) {
    for (const [date, cell] of cells) {
      const box = cell.getBoundingClientRect();
      if (
        clientX >= box.left &&
        clientX < box.right &&
        clientY >= box.top &&
        clientY < box.bottom
      ) {
        return date;
      }
    }
    return null;
  }

  const onMove = useEffectEvent((event: globalThis.PointerEvent) => {
    const day = dayAt(event);
    if (day && current.current && day !== current.current.to) {
      update({ ...current.current, to: day });
    }
  });

  const onUp = useEffectEvent((event: globalThis.PointerEvent) => {
    if (!current.current) return;
    const [first, last] = inOrder({
      from: current.current.from,
      to: dayAt(event) ?? current.current.to,
    });
    update(null);
    onSelect(first, last);
  });

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === 'Escape') update(null);
  });

  useEffect(() => {
    if (!selecting) return;
    const move = (event: globalThis.PointerEvent) => {
      onMove(event);
    };
    const up = (event: globalThis.PointerEvent) => {
      onUp(event);
    };
    const key = (event: KeyboardEvent) => {
      onKey(event);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('keydown', key);
    };
  }, [selecting]);

  const pointer = useRef('');

  return {
    selected: range && inOrder(range),
    /** For the button that fills a day's cell. */
    cellProps: (day: LocalDate) => ({
      onPointerDown: (event: PointerEvent) => {
        pointer.current = event.pointerType;
        // Touch scrolls instead, and a tap picks one day.
        if (event.button === 0 && event.pointerType !== 'touch' && !busy)
          update({ from: day, to: day });
      },
      onClick: (event: MouseEvent) => {
        // A mouse or pen is handled when released, after any drag.
        if (event.detail === 0 || (pointer.current === 'touch' && !busy)) onSelect(day, day);
      },
    }),
  };
}
