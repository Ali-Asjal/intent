import { describe, expect, it } from 'vitest';
import { cleanTag, knownTags, suggestedTags } from './tag';

describe('a typed tag', () => {
  it('takes the spelling already in use', () => {
    expect(cleanTag('  health ', suggestedTags)).toBe('Health');
    expect(cleanTag('side   project', ['Side project'])).toBe('Side project');
    expect(cleanTag('Music', suggestedTags)).toBe('Music');
  });

  it('is no tag when there is nothing in it, and is cut to fit', () => {
    expect(cleanTag('   ', [])).toBeNull();
    expect(cleanTag('x'.repeat(40), [])).toHaveLength(24);
  });
});

it('lists every tag once, suggestions first', () => {
  expect(knownTags([null, 'Music', 'health', 'music', 'Garden'])).toEqual([
    ...suggestedTags,
    'Music',
    'Garden',
  ]);
});
