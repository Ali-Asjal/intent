'use client';

import { useEffect, useEffectEvent, useRef, useState, type PointerEvent } from 'react';
import type { LocalDate } from '@/domain/schedule/calendar';
import { defaultLength, placeAt, selectionBetween, step } from '@/domain/schedule/grid';
import { dayMinutes, type Timed } from '@/domain/schedule/layout';
import type { GridElements } from './grid-elements';
import { slop, useTouchHold } from './use-touch-hold';

/** How near the top or bottom of the view a drag has to be to scroll it, and how fast. */
const edge = 32;
const speed = 8;
/** What a finger that rests picks, before it is dragged any further. */
const held = 30;

type Options = {
  day: LocalDate;
  elements: GridElements;
  /** A card is open, so a press only closes it. */
  busy: boolean;
  onSelect: (slot: Timed) => void;
};

/**
 * Dragging across empty time in one day's column. A press without a drag picks an hour. A finger
 * has to rest first, because otherwise it scrolls.
 */
export function useTimeSelection({ day, elements, busy, onSelect }: Options) {
  const [anchor, setAnchor] = useState<number | null>(null);
  const [selection, setSelection] = useState<Timed | null>(null);
  const pointerY = useRef(0);
  const byTouch = useRef(false);
  const pressedAt = useRef({ x: 0, y: 0 });
  const { setSurface, isHeld, press, release } = useTouchHold();
  const pressed = anchor !== null;

  function minuteUnder(y: number) {
    const box = elements.columns.get(day)?.getBoundingClientRect();
    return box ? ((y - box.top) / box.height) * dayMinutes : 0;
  }

  function clear() {
    release();
    setAnchor(null);
    setSelection(null);
  }

  function extend() {
    if (anchor === null) return;
    const minute = minuteUnder(pointerY.current);
    if (selection === null && Math.abs(minute - anchor) < step / 2) return;
    const next = selectionBetween(anchor, minute);
    // Only when it reaches another quarter hour, to draw no more than needed.
    if (next.startMinute !== selection?.startMinute || next.durationMin !== selection.durationMin) {
      setSelection(next);
    }
  }

  function pick() {
    if (anchor === null) return;
    onSelect(selection ?? placeAt(Math.floor(anchor / 30) * 30, defaultLength));
    clear();
  }

  const onFrame = useEffectEvent(() => {
    const view = elements.scroller;
    if (!view || selection === null) return;
    const { bottom } = view.getBoundingClientRect();
    const top = elements.header?.getBoundingClientRect().bottom ?? 0;
    const y = pointerY.current;
    const by = y < top + edge ? -speed : y > bottom - edge ? speed : 0;
    if (by === 0) return;
    view.scrollTop += by;
    extend();
  });
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === 'Escape') clear();
  });

  useEffect(() => {
    if (!pressed) return;
    let frame = requestAnimationFrame(function next() {
      onFrame();
      frame = requestAnimationFrame(next);
    });
    const key = (event: KeyboardEvent) => {
      onKey(event);
    };
    window.addEventListener('keydown', key);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', key);
    };
  }, [pressed]);

  return {
    selection,
    /** The ref of that part, for its touches. */
    setSurface,
    /** For the empty part of the column. */
    surfaceProps: {
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        if (event.button !== 0 || busy) return;
        pointerY.current = event.clientY;
        pressedAt.current = { x: event.clientX, y: event.clientY };
        byTouch.current = event.pointerType === 'touch';
        const minute = minuteUnder(event.clientY);
        setAnchor(minute);
        if (byTouch.current) {
          press(() => {
            setSelection(placeAt(Math.floor(minute / step) * step, held));
          });
        } else event.currentTarget.setPointerCapture(event.pointerId);
      },
      onPointerMove: (event: PointerEvent<HTMLElement>) => {
        if (anchor === null) return;
        if (byTouch.current && !isHeld()) {
          // A finger on the move is scrolling or swiping, not choosing a time.
          const { x, y } = pressedAt.current;
          if (Math.hypot(event.clientX - x, event.clientY - y) > slop) clear();
          return;
        }
        pointerY.current = event.clientY;
        extend();
      },
      onPointerUp: () => {
        // Lifting a finger after a tap is followed by a click, which would close what this opens.
        if (byTouch.current && !isHeld()) {
          release();
          return;
        }
        pick();
      },
      onClick: () => {
        if (byTouch.current) pick();
      },
      onPointerCancel: clear,
    },
  };
}
