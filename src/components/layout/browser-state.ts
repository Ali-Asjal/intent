'use client';

import { useCallback, useMemo, useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();
// Holds the value for this visit when storage is blocked.
const unsaved = new Map<string, boolean>();

const unsavedText = new Map<string, string>();

function readText(key: string) {
  try {
    const stored = window.localStorage.getItem(key);
    if (stored !== null) return stored;
  } catch {
    // Storage is blocked.
  }
  return unsavedText.get(key) ?? '';
}

function writeText(key: string, value: string) {
  unsavedText.set(key, value);
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage is blocked.
  }
  listeners.forEach((listener) => {
    listener();
  });
}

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

/** A set of names remembered by this browser, such as the things that have been switched off. */
export function useStoredSet(key: string) {
  const stored = useSyncExternalStore(
    subscribeToFlags,
    () => readText(key),
    () => '',
  );
  const values = useMemo(() => new Set(stored.split('\n').filter(Boolean)), [stored]);

  const toggle = useCallback(
    (name: string) => {
      const next = new Set(readText(key).split('\n').filter(Boolean));
      if (!next.delete(name)) next.add(name);
      writeText(key, [...next].join('\n'));
    },
    [key],
  );

  return [values, toggle] as const;
}

/** Any text remembered by this browser, empty until something is. */
export function useStoredText(key: string) {
  const stored = useSyncExternalStore(
    subscribeToFlags,
    () => readText(key),
    () => '',
  );
  const setValue = useCallback(
    (next: string) => {
      writeText(key, next);
    },
    [key],
  );
  return [stored, setValue] as const;
}

/** One of a few choices, remembered by this browser. */
export function useStoredChoice<Choice extends string>(
  key: string,
  choices: readonly Choice[],
  fallback: Choice,
) {
  const stored = useSyncExternalStore(
    subscribeToFlags,
    () => readText(key),
    () => '',
  );
  const setValue = useCallback(
    (next: Choice) => {
      writeText(key, next);
    },
    [key],
  );
  return [choices.find((choice) => choice === stored) ?? fallback, setValue] as const;
}
