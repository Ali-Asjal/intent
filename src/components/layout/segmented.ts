import { cn } from '@/components/ui/cn';

/** Styles for a pill of mutually exclusive choices. */
export const segmentedGroup = 'flex rounded-full bg-muted p-0.5';

export function segmentedItem(selected: boolean) {
  return cn(
    'h-7 rounded-full text-muted-foreground hover:bg-transparent hover:text-foreground',
    selected && 'bg-raised text-foreground shadow-lift hover:bg-raised',
  );
}
