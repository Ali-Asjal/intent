import { afterEach, describe, expect, it, vi } from 'vitest';
import { describeError, logError } from './log';

afterEach(() => vi.restoreAllMocks());

const secret = 'ada@example.test wrote\n    at the library';

describe('logging an error', () => {
  it('says where it failed without its message', () => {
    const lines: string[] = [];
    vi.spyOn(console, 'error').mockImplementation((line: string) => void lines.push(line));

    logError('api', new TypeError(secret), {
      route: '/api/v1/goals/[goalId]',
      method: 'PATCH',
      request: 'fra1::abc',
    });

    expect(lines).toHaveLength(1);
    expect(lines[0]).not.toMatch(/ada@|library/);
    const logged = JSON.parse(lines[0] ?? '') as { at: string[] };
    expect(logged).toMatchObject({
      event: 'api',
      route: '/api/v1/goals/[goalId]',
      method: 'PATCH',
      request: 'fra1::abc',
      error: 'TypeError',
    });
    expect(logged.at[0]).toContain('log.test.ts');
  });

  it('keeps a database error’s code and table, and nothing longer', () => {
    const error = Object.assign(new Error('Unique constraint'), {
      code: 'P2002',
      status: 'not a single word',
      meta: { modelName: 'Goal', target: secret },
    });

    expect(describeError(error)).toMatchObject({ code: 'P2002', model: 'Goal', status: undefined });
    expect(JSON.stringify(describeError(error))).not.toContain('ada@');
  });

  it('leaves out the stack when it can’t tell the message apart', () => {
    const error = new Error('first');
    expect(error.stack).toContain('first'); // built on first reading, so read before the message changes
    error.message = secret;

    expect(describeError(error)).toMatchObject({ at: [] });
  });

  it('gives only the type of something that isn’t an error', () => {
    expect(describeError(secret)).toEqual({ error: 'string' });
  });
});
