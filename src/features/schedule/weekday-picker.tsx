import { Button } from '@/components/ui/button';

const names = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

type WeekdayPickerProps = {
  /** 1 = Monday, 7 = Sunday. Never empty. */
  chosen: readonly number[];
  onChange: (weekdays: number[]) => void;
};

/** The days a weekly repeat falls on. The last one can't be taken away. */
export function WeekdayPicker({ chosen, onChange }: Readonly<WeekdayPickerProps>) {
  return (
    <div role="group" aria-label="Repeat on" className="mt-1 flex gap-1">
      {names.map((name, index) => {
        const day = index + 1;
        const on = chosen.includes(day);
        return (
          <Button
            key={name}
            variant={on ? 'primary' : 'outline'}
            size="icon"
            className="size-9 rounded-full"
            aria-label={name}
            aria-pressed={on}
            onClick={() => {
              const others = chosen.filter((one) => one !== day);
              if (!on) onChange([...chosen, day]);
              else if (others.length > 0) onChange(others);
            }}
          >
            {name.charAt(0)}
          </Button>
        );
      })}
    </div>
  );
}
