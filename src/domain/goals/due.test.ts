import { expect, it } from 'vitest';
import { dueState } from './due';

it('says how near a due date is', () => {
  const today = '2026-12-31';
  expect(dueState('2026-12-30', today)).toBe('overdue');
  expect(dueState('2026-12-31', today)).toBe('today');
  expect(dueState('2027-01-01', today)).toBe('tomorrow');
  expect(dueState('2027-01-02', today)).toBe('later');
});
