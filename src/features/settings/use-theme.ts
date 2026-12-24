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

function apply(theme: Theme) {
  const root = document.documentElement;
  if (theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = theme;
  const color = getComputedStyle(document.body).backgroundColor;
  for (const bar of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    bar.content = color;
  }
  listeners.forEach((listener) => {
    listener();
  });
}

function choose(theme: Theme) {
  // A cookie, so the server can render the right colours from the first paint.
  const age = theme === 'system' ? 0 : 60 * 60 * 24 * 365;
  document.cookie = `${themeCookie}=${theme}; path=/; max-age=${String(age)}; samesite=lax`;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Firefox has only lately gained these. Without one the colours change at once.
  if (still || !('startViewTransition' in document)) {
    apply(theme);
    return;
  }
  document.startViewTransition(() => {
    apply(theme);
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
