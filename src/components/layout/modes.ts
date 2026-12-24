import { CalendarDays, GalleryVerticalEnd, Target } from 'lucide-react';

export type Workspace = 'calendar' | 'goals' | 'sessions' | 'settings';

// Settings is reached from the bottom of the sidebar, so it is not part of the switcher.
export const modes = [
  { workspace: 'calendar', label: 'Calendar', href: '/today', Icon: CalendarDays },
  { workspace: 'goals', label: 'Goals', href: '/goals', Icon: Target },
  { workspace: 'sessions', label: 'Sessions', href: '/sessions', Icon: GalleryVerticalEnd },
] as const;
