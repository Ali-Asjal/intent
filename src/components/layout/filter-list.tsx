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
            className={cn(
              'w-full justify-start',
              option === selected && 'bg-muted shadow-[inset_3px_0_0_var(--primary)]',
            )}
            onClick={() => {
              onSelect(option);
            }}
          >
            {option}
          </Button>
        </li>
      ))}
    </ul>
  );
}
