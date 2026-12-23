'use client';

import { useEffect, useEffectEvent, useState } from 'react';
import { useMediaQuery, useStoredFlag } from './browser-state';

export const sidebarId = 'sidebar';
export const sidebarToggleId = 'sidebar-toggle';

const typingTargets = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

/**
 * Wide windows start with the sidebar open and remember the choice. Narrow ones start closed,
 * because there the sidebar pushes the canvas down.
 */
export function useSidebar() {
  const wide = useMediaQuery('(min-width: 48rem)', true);
  const [wideOpen, setWideOpen] = useStoredFlag('intent:sidebar', true);
  const [narrowOpen, setNarrowOpen] = useState(false);
  const open = wide ? wideOpen : narrowOpen;

  function toggle() {
    // Focus would be lost if it stayed inside a sidebar that is closing.
    if (open && document.getElementById(sidebarId)?.contains(document.activeElement)) {
      document.getElementById(sidebarToggleId)?.focus();
    }
    if (wide) setWideOpen(!open);
    else setNarrowOpen(!open);
  }

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.key.toLowerCase() !== 'b' || !(event.ctrlKey || event.metaKey)) return;
    if (event.altKey || event.shiftKey || event.repeat || event.defaultPrevented) return;
    // Ctrl+B means bold while writing.
    if (event.target instanceof Element && event.target.closest(typingTargets)) return;
    event.preventDefault();
    toggle();
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      onKeyDown(event);
    };
    window.addEventListener('keydown', listener);
    return () => {
      window.removeEventListener('keydown', listener);
    };
  }, []);

  return { open, wideOpen, narrowOpen, toggle };
}
