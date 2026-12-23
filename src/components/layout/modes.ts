import { CalendarDays, Target } from 'lucide-react';

export type Workspace = 'calendar' | 'goals' | 'sessions' | 'settings';

// Sessions is reached from the dock, so it is not part of the switcher.
export const modes = [
  { workspace: 'calendar', label: 'Calendar', href: '/today', Icon: CalendarDays },
  { workspace: 'goals', label: 'Goals', href: '/goals', Icon: Target },
] as const;
