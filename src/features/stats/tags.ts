import type { Session } from '@/contracts/sessions';
import { knownTags, tagKey } from '@/domain/goals/tag';

export const noTag = 'No tag';
const colours = 8;

/** A tag's place among all of them and its colour, which stay the same whatever is filtered. */
export function tagStyles(sessions: readonly Session[]) {
  // Oldest first, so that a new tag never takes another's colour.
  const tags = knownTags(sessions.map((session) => session.tag).reverse());
  const places = new Map(tags.map((tag, index) => [tagKey(tag), index]));
  return (tag: string | null) => {
    const place = tag === null ? undefined : places.get(tagKey(tag));
    return {
      name: tag === null || place === undefined ? noTag : (tags[place] ?? tag),
      order: place ?? Infinity,
      // Past the last colour they share a grey. The names beside them still tell them apart.
      color:
        place !== undefined && place < colours
          ? `var(--series-${String(place + 1)})`
          : 'var(--series-other)',
    };
  };
}

export type TagStyles = ReturnType<typeof tagStyles>;
