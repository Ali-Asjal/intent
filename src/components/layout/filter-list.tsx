import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';

type FilterListProps<Option extends string> = {
  options: readonly Option[];
  /** `null` while something else decides. */
  selected: Option | null;
  onSelect: (option: Option) => void;
};

export function FilterList<Option extends string>({
  options,
  selected,
  onSelect,
}: FilterListProps<Option>) {
  return (
    <ul className="flex flex-col gap-0.5">
      {options.map((option) => (
        <li key={option}>
          <Button
            variant="ghost"
            size="sm"
            aria-pressed={option === selected}
            data-dismiss
            className={cn(
              'w-full justify-between text-muted-foreground after:size-1.5 after:shrink-0 after:scale-0 after:rounded-full after:bg-highlight after:transition-[scale] hover:text-foreground',
              option === selected && 'bg-muted font-semibold text-foreground after:scale-100',
            )}
            onClick={() => {
              onSelect(option);
            }}
          >
            <span className="min-w-0 truncate">{option}</span>
          </Button>
        </li>
      ))}
    </ul>
  );
}
