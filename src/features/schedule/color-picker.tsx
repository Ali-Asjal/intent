import { useId } from 'react';
import { cn } from '@/components/ui/cn';
import { blockColors, type BlockColor } from '@/domain/schedule/blocks';
import { colorFills, colorLabels } from './block-style';

type ColorPickerProps = {
  /** `null` leaves the colour to the goal or type. */
  value: BlockColor | null;
  onChange: (color: BlockColor | null) => void;
};

export function ColorPicker({ value, onChange }: Readonly<ColorPickerProps>) {
  const name = useId();

  return (
    <fieldset>
      <legend className="sr-only">Colour</legend>
      <div className="flex flex-wrap items-center gap-0.5">
        {[null, ...blockColors].map((color) => {
          const label = color ? colorLabels[color] : 'Automatic colour';
          return (
            <label key={label} title={label} className="relative flex size-6 cursor-pointer">
              <input
                type="radio"
                name={name}
                aria-label={label}
                className="peer absolute inset-0 cursor-pointer appearance-none rounded-full"
                checked={value === color}
                onChange={() => {
                  onChange(color);
                }}
              />
              <span
                aria-hidden
                className={cn(
                  'pointer-events-none m-auto flex size-5 items-center justify-center rounded-full text-[0.65rem] font-semibold ring-offset-2 ring-offset-card peer-checked:ring-2 peer-checked:ring-foreground peer-focus-visible:outline-2 peer-focus-visible:outline-ring',
                  color ? colorFills[color][0] : 'border border-input',
                )}
              >
                {color ? '' : 'A'}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
