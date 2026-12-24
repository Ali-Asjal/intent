import { Progress as ProgressPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from './cn';

type ProgressProps = Omit<ComponentProps<typeof ProgressPrimitive.Root>, 'value' | 'max'> & {
  value: number;
  max: number;
  'aria-label': string;
  /** Draws the bar as this many equal parts. */
  parts?: number;
  indicatorClassName?: string;
};

export function Progress({
  className,
  value,
  max,
  parts = 1,
  indicatorClassName,
  ...props
}: ProgressProps) {
  const percent = max > 0 ? Math.min(Math.max(value / max, 0), 1) * 100 : 0;

  return (
    <ProgressPrimitive.Root
      className={cn('h-2 w-full overflow-hidden rounded-full bg-muted', className)}
      // Gaps cut at each part, unless there are too many to tell apart.
      style={
        parts > 1 && parts <= 20
          ? {
              maskImage: `repeating-linear-gradient(to right, #000 0 calc((100% + 3px) / ${String(parts)} - 3px), transparent 0 calc((100% + 3px) / ${String(parts)}))`,
            }
          : undefined
      }
      value={value}
      max={max}
      {...props}
    >
      <ProgressPrimitive.Indicator
        className={cn(
          'h-full bg-primary transition-[width] duration-500 motion-reduce:transition-none',
          indicatorClassName,
        )}
        style={{ width: `${String(percent)}%` }}
      />
    </ProgressPrimitive.Root>
  );
}
