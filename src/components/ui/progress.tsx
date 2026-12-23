import { Progress as ProgressPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from './cn';

type ProgressProps = Omit<ComponentProps<typeof ProgressPrimitive.Root>, 'value' | 'max'> & {
  value: number;
  max: number;
  'aria-label': string;
};

export function Progress({ className, value, max, ...props }: ProgressProps) {
  const percent = max > 0 ? Math.min(Math.max(value / max, 0), 1) * 100 : 0;

  return (
    <ProgressPrimitive.Root
      className={cn('h-1.5 w-full overflow-hidden rounded-full bg-muted', className)}
      value={value}
      max={max}
      {...props}
    >
      <ProgressPrimitive.Indicator
        className="h-full bg-primary"
        style={{ width: `${String(percent)}%` }}
      />
    </ProgressPrimitive.Root>
  );
}
