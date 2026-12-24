import { AlignJustify, LayoutGrid, Rows3, SquareKanban } from 'lucide-react';

/** The ways to lay goals out. Each shows the same things, for a different number of goals. */
export const goalLayouts = [
  { value: 'list', label: 'List', Icon: Rows3 },
  // One column wide on a phone, where it would be the same as the list.
  { value: 'grid', label: 'Grid', Icon: LayoutGrid, className: 'max-sm:hidden' },
  { value: 'compact', label: 'Compact', Icon: AlignJustify },
  { value: 'board', label: 'Board', Icon: SquareKanban },
] as const;

export type GoalLayout = (typeof goalLayouts)[number]['value'];
