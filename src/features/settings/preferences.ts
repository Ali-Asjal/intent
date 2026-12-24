'use client';

import { useStoredChoice, useStoredFlag } from '@/components/layout/browser-state';

export const sessionLengths = ['0', '25', '50', '90'] as const;

export const lengthLabels: Record<(typeof sessionLengths)[number], string> = {
  '0': 'Open-ended',
  '25': '25 minutes',
  '50': '50 minutes',
  '90': '90 minutes',
};

/** The length a new session is offered. `0` runs until it is finished. */
export function useSessionLength() {
  return useStoredChoice('intent:session-length', sessionLengths, '0');
}

export function useShowSessions() {
  return useStoredFlag('intent:show-sessions', true);
}
