import { describe, expect, it } from 'vitest';
import { milestoneProgress } from './progress';

describe('milestoneProgress', () => {
  it('has no progress to report without milestones', () => {
    expect(milestoneProgress([])).toBeNull();
  });

  it('counts completed milestones', () => {
    const done = { completedAt: '2026-12-01T00:00:00.000Z' };

    expect(milestoneProgress([done, { completedAt: null }, done])).toEqual({
      completed: 2,
      total: 3,
    });
  });
});
