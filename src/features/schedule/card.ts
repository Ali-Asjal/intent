// The cards that open beside a block share their size and where they go.

// The card and the gap beside it.
const cardWidth = 344;
const anchorWidth = 240;

export const cardClasses =
  'animate-pop-in z-50 max-h-(--radix-popover-content-available-height) w-[min(20rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border bg-raised p-3 shadow-float';

/**
 * A day view column fills the window, leaving no room beside it. Anchoring to its left part keeps
 * the card next to where the block starts.
 */
export const anchorRect = ({ x, y, width, height }: DOMRect) =>
  new DOMRect(x, y, Math.min(width, anchorWidth), height);

/** Beside the block, or below it where neither side has room. */
export function cardSide(box: DOMRect): 'right' | 'left' | 'bottom' {
  const { left, right } = anchorRect(box);
  if (right + cardWidth < window.innerWidth) return 'right';
  return left > cardWidth ? 'left' : 'bottom';
}
