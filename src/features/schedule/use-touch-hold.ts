'use client';

import { useCallback, useEffect, useRef } from 'react';

/** How long a finger rests before it is choosing and not scrolling. */
const holdMs = 300;
/** How far it may slip and still be resting. */
export const slop = 10;

/**
 * Tells a finger that rests, and may then be dragged to choose something, from one that scrolls or
 * taps. While it is held the page stays still, and lifting it is not followed by a click.
 */
export function useTouchHold() {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const held = useRef(false);

  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );

  // On the element from the start, because a browser decides at the first touch whether it has to
  // wait to be told not to scroll.
  const setSurface = useCallback((element: HTMLElement | null) => {
    if (!element) return;
    const still = (event: TouchEvent) => {
      if (held.current && event.cancelable) event.preventDefault();
    };
    const lifted = (event: TouchEvent) => {
      still(event);
      held.current = false;
    };
    // The menu that a long press opens.
    const noMenu = (event: Event) => {
      if (held.current) event.preventDefault();
    };
    element.addEventListener('touchmove', still, { passive: false });
    element.addEventListener('touchend', lifted, { passive: false });
    element.addEventListener('contextmenu', noMenu);
    return () => {
      element.removeEventListener('touchmove', still);
      element.removeEventListener('touchend', lifted);
      element.removeEventListener('contextmenu', noMenu);
    };
  }, []);

  return {
    /** For the element whose touches these are, or one around it. */
    setSurface,
    isHeld: () => held.current,
    /** A finger has come down. Calls back if it rests there. */
    press: (onHold: () => void) => {
      clearTimeout(timer.current);
      held.current = false;
      timer.current = setTimeout(() => {
        held.current = true;
        // Felt, where the phone allows it, because the finger covers what has changed.
        if ('vibrate' in navigator) navigator.vibrate(10);
        onHold();
      }, holdMs);
    },
    /** It has moved off, been lifted or been taken over by scrolling. */
    release: () => {
      clearTimeout(timer.current);
    },
  };
}
