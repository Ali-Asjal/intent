import { cn } from '@/components/ui/cn';

/** Styles for a pill of mutually exclusive choices. */
export const segmentedGroup = 'flex rounded-full border bg-muted p-0.5';

export function segmentedItem(selected: boolean) {
  return cn('h-7 rounded-full', selected && 'bg-card shadow-sm hover:bg-card');
}
