/** How every box to type or choose in looks. Its height and width are up to whoever shows it. */
export const fieldClasses =
  'rounded-md border border-input bg-card px-3 text-sm placeholder:text-muted-foreground hover:border-foreground/60 focus-visible:border-ring focus-visible:-outline-offset-1 disabled:pointer-events-none disabled:opacity-50 pointer-coarse:text-base';

/** Room for the arrow of a list, and lines as tall as its box, so that only the first shows. */
const selectLine = {
  sm: 'h-8 pr-8 leading-[calc(2rem-2px)] pointer-coarse:h-10 pointer-coarse:leading-[calc(2.5rem-2px)]',
  md: 'h-9 pr-8 leading-[calc(2.25rem-2px)] pointer-coarse:h-11 pointer-coarse:leading-[calc(2.75rem-2px)]',
};

/** A list to choose from, on one line. */
export const selectClasses = `${fieldClasses} ${selectLine.md}`;
export const smallSelectClasses = `${fieldClasses} ${selectLine.sm}`;
