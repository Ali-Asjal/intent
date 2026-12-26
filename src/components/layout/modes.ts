import { CalendarDays, GalleryVerticalEnd, House, Target } from 'lucide-react';

export type Workspace = 'home' | 'calendar' | 'goals' | 'sessions' | 'settings';

// Settings is reached from the bottom of the sidebar, or the header of Home, so it is not part of
// the switcher.
export const modes = [
  { workspace: 'home', label: 'Home', href: '/home', Icon: House },
  { workspace: 'calendar', label: 'Calendar', href: '/today', Icon: CalendarDays },
  { workspace: 'goals', label: 'Goals', href: '/goals', Icon: Target },
  { workspace: 'sessions', label: 'Sessions', href: '/sessions', Icon: GalleryVerticalEnd },
] as const;
