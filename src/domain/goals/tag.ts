/** Tags say what kind of work something is. Goals have them, and so do sessions without a goal. */

/** Offered to everyone, always in this order. Anyone can write their own. */
export const suggestedTags = ['Academics', 'Content', 'Business', 'Personal', 'Health'] as const;

export const tagLength = 24;

/** Spelling aside from capitals doesn't make a new tag. */
export const tagKey = (tag: string) => tag.toLowerCase();

/** Written the way it already is elsewhere, with stray spaces gone. Empty is no tag. */
export function cleanTag(typed: string, known: readonly string[]): string | null {
  const tag = typed.trim().replace(/\s+/g, ' ').slice(0, tagLength).trim();
  if (!tag) return null;
  return known.find((one) => tagKey(one) === tagKey(tag)) ?? tag;
}

/** Every tag once, suggestions first and then the rest in the order they were first used. */
export function knownTags(used: readonly (string | null)[]): string[] {
  const tags = new Map<string, string>();
  for (const tag of [...suggestedTags, ...used]) {
    if (tag !== null && !tags.has(tagKey(tag))) tags.set(tagKey(tag), tag);
  }
  return [...tags.values()];
}
