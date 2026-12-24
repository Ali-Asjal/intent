/** How every box to type or choose in looks. Its height and width are up to whoever shows it. */
export const fieldClasses =
  'rounded-md border border-input bg-card px-3 text-sm placeholder:text-muted-foreground hover:border-foreground/60 focus-visible:border-ring focus-visible:-outline-offset-1 disabled:pointer-events-none disabled:opacity-50 pointer-coarse:text-base';

/** A list to choose from, on one line. */
export const selectClasses = `h-9 pointer-coarse:h-11 ${fieldClasses}`;
