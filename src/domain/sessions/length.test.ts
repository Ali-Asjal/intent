import { describe, expect, it } from 'vitest';
import { clampLength, dialLength, readLength, stepLength } from './length';

it('keeps a length between five minutes and eight hours, or none', () => {
  expect([0, 1, 37.4, 5000].map(clampLength)).toEqual([0, 5, 37, 480]);
});

it('reads a kept length, and anything else as no set length', () => {
  expect(['25', '0', '', 'soon', '900'].map(readLength)).toEqual([25, 0, 0, 0, 480]);
});

it('steps between no set length and the longest', () => {
  expect([stepLength(0, 1), stepLength(5, -1), stepLength(60, -15)]).toEqual([5, 0, 45]);
  expect(stepLength(475, 15)).toBe(480);
});

describe('the dial', () => {
  it('reads the time clockwise from the top, which is no set length', () => {
    expect(dialLength(null, 0, -1)).toBe(0);
    expect(dialLength(null, 1, 0)).toBe(120);
    expect(dialLength(null, 0, 1)).toBe(240);
    expect(dialLength(null, -1, 0)).toBe(360);
  });

  it('stops at an end when dragged across the top', () => {
    expect(dialLength(470, 0.1, -1)).toBe(480);
    expect(dialLength(10, -0.1, -1)).toBe(0);
    expect(dialLength(0, -0.1, -1)).toBe(0);
  });
});
