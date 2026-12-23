import { useId } from 'react';
import { cn } from '@/components/ui/cn';
import { blockColors, type BlockColor } from '@/domain/schedule/blocks';
import { colorLabels, goalColorClasses } from '../goals/colors';

type ColorPickerProps = (
  | {
      /** `null` leaves the colour to the goal or type. */
      value: BlockColor | null;
      onChange: (color: BlockColor | null) => void;
      automatic?: true;
    }
  | { value: BlockColor; onChange: (color: BlockColor) => void; automatic: false }
) & { showLegend?: boolean };

export function ColorPicker(props: Readonly<ColorPickerProps>) {
  const name = useId();
  const { value, showLegend = false } = props;
  const choices = props.automatic === false ? blockColors : [null, ...blockColors];

  return (
    <fieldset>
      <legend className={showLegend ? 'mb-1 text-sm font-medium' : 'sr-only'}>Colour</legend>
      <div className="flex flex-wrap items-center gap-0.5">
        {choices.map((color) => {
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
                  if (props.automatic !== false) props.onChange(color);
                  else if (color) props.onChange(color);
                }}
              />
              <span
                aria-hidden
                className={cn(
                  'pointer-events-none m-auto flex size-5 items-center justify-center rounded-full text-[0.65rem] font-semibold ring-offset-2 ring-offset-card peer-checked:ring-2 peer-checked:ring-foreground peer-focus-visible:outline-2 peer-focus-visible:outline-ring',
                  color ? goalColorClasses[color] : 'border border-input',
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
