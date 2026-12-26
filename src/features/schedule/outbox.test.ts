import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Block } from '@/contracts/blocks';
import { emptyValues } from './block-form';
import { keepOutbox, readOutbox, type Change, type Unsent } from './outbox';
import { predictionFor } from './predict';

// 22 December 2026 is a Tuesday.
const range = { from: '2026-12-21', to: '2027-01-10' };

const day: Block = {
  id: 's',
  seriesId: 's',
  occurrenceDate: '2026-12-22',
  title: 'Write',
  notes: null,
  kind: 'TASK',
  date: '2026-12-22',
  endDate: null,
  startMinute: 540,
  durationMin: 60,
  isImportant: false,
  completed: false,
  completedAt: null,
  weekdays: [2],
  goalId: 'g',
  milestoneId: 'm',
  color: null,
  goalColor: 'teal',
};

const changes: Change[] = [
  {
    type: 'new',
    values: { ...emptyValues('2026-12-23', 600, 30), title: 'Call' },
    id: 'n',
    milestoneId: null,
    goalColor: null,
  },
  {
    type: 'edit',
    block: day,
    changes: { startMinute: 720, durationMin: 60 },
    scope: 'future',
    nextId: 'next',
    goalColor: 'teal',
  },
  { type: 'toggle', block: day, at: '2026-12-22T09:30:00.000Z' },
  { type: 'removal', block: day, scope: 'day' },
  { type: 'drop', id: 's' },
];

const request = { method: 'DELETE', path: '/blocks/s' } as const;

beforeEach(() => {
  const stored = new Map<string, string>();
  vi.stubGlobal('window', {
    sessionStorage: {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
      removeItem: (key: string) => stored.delete(key),
    },
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the outbox', () => {
  it.each(changes)('keeps enough of a "$type" change to show it again', (change) => {
    keepOutbox('me', [{ request, change }]);
    const [read] = readOutbox('me');
    expect(read).toEqual({ request, change });
    expect(predictionFor(read?.change)([day], range)).toEqual(predictionFor(change)([day], range));
  });

  it('still sends a change it cannot show', () => {
    keepOutbox('me', [{ request, change: { type: 'gone' } } as unknown as Unsent]);
    expect(readOutbox('me')).toEqual([{ request }]);
  });

  it('still sends what an earlier version of the app kept', () => {
    window.sessionStorage.setItem(
      'intent:outbox',
      JSON.stringify({ userId: 'me', requests: [request] }),
    );
    expect(readOutbox('me')).toEqual([{ request }]);
  });

  it('gives nothing to another account', () => {
    keepOutbox('me', [{ request }]);
    expect(readOutbox('someone else')).toEqual([]);
  });
});
