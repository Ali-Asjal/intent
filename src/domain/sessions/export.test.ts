import { describe, expect, it } from 'vitest';
import { toCsv } from './csv';
import { currentStreak } from './streak';

describe('CSV', () => {
  it('quotes commas, quotes and new lines', () => {
    expect(toCsv([['a,b', 'say "hi"', 'one\ntwo', 'plain']])).toBe(
      '"a,b","say ""hi""","one\ntwo",plain',
    );
  });

  it('stops a spreadsheet running a title as a formula', () => {
    expect(toCsv([['=1+1', '@x', '-2', 'ok']])).toBe("'=1+1,'@x,'-2,ok");
  });
});

describe('a streak', () => {
  const today = '2026-12-23';

  it('counts days in a row up to today', () => {
    expect(currentStreak(new Set(['2026-12-23', '2026-12-22', '2026-12-20']), today)).toBe(2);
  });

  it('survives until the end of a day not yet worked', () => {
    expect(currentStreak(new Set(['2026-12-22', '2026-12-21']), today)).toBe(2);
    expect(currentStreak(new Set(['2026-12-21']), today)).toBe(0);
  });
});
