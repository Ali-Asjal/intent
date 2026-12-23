'use client';

import { useCallback, useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();
// Holds the value for this visit when storage is blocked.
const unsaved = new Map<string, boolean>();

function subscribeToFlags(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener('storage', onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener('storage', onChange);
  };
}

function readFlag(key: string, fallback: boolean) {
  try {
    const stored = window.localStorage.getItem(key);
    if (stored !== null) return stored === 'true';
  } catch {
    // Storage is blocked.
  }
  return unsaved.get(key) ?? fallback;
}

/** A display preference remembered by this browser. */
export function useStoredFlag(key: string, fallback: boolean) {
  const value = useSyncExternalStore(
    subscribeToFlags,
    () => readFlag(key, fallback),
    () => fallback,
  );

  const setValue = useCallback(
    (next: boolean) => {
      unsaved.set(key, next);
      try {
        window.localStorage.setItem(key, String(next));
      } catch {
        // Storage is blocked.
      }
      listeners.forEach((listener) => {
        listener();
      });
    },
    [key],
  );

  return [value, setValue] as const;
}

export function useMediaQuery(query: string, serverValue: boolean) {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => {
        list.removeEventListener('change', onChange);
      };
    },
    [query],
  );

  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => serverValue,
  );
}
