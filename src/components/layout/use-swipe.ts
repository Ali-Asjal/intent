'use client';

import { useRef, type TouchEvent } from 'react';

/** Further than a wobble while tapping or scrolling, and quicker than a press and hold. */
const least = 56;
const longestMs = 400;

/** Calls back after a quick sideways swipe of one finger: `-1` to the left, `1` to the right. */
export function useSwipe(onSwipe: (direction: -1 | 1) => void) {
  const from = useRef<{ x: number; y: number; at: number } | null>(null);
  return {
    onTouchStart: (event: TouchEvent) => {
      const touch = event.touches.item(0);
      from.current =
        touch && event.touches.length === 1
          ? { x: touch.clientX, y: touch.clientY, at: event.timeStamp }
          : null;
    },
    onTouchEnd: (event: TouchEvent) => {
      const touch = event.changedTouches.item(0);
      const start = from.current;
      from.current = null;
      if (!touch || !start || event.timeStamp - start.at > longestMs) return;
      const x = touch.clientX - start.x;
      // Mostly sideways, or it was meant as a scroll.
      if (Math.abs(x) < least || Math.abs(x) < 2 * Math.abs(touch.clientY - start.y)) return;
      onSwipe(x < 0 ? -1 : 1);
    },
    onTouchCancel: () => {
      from.current = null;
    },
  };
}
