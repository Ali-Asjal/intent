'use client';

import { useSyncExternalStore } from 'react';
import { themeCookie, toTheme, type Theme } from '@/components/layout/theme';

const listeners = new Set<() => void>();

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

// A cookie, so the server can render the right colours from the first paint.
function choose(theme: Theme) {
  const root = document.documentElement;
  if (theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = theme;
  const age = theme === 'system' ? 0 : 60 * 60 * 24 * 365;
  document.cookie = `${themeCookie}=${theme}; path=/; max-age=${String(age)}; samesite=lax`;
  listeners.forEach((listener) => {
    listener();
  });
}

export function useTheme() {
  const theme = useSyncExternalStore(
    subscribe,
    () => toTheme(document.documentElement.dataset.theme),
    () => 'system' as const,
  );
  return [theme, choose] as const;
}
