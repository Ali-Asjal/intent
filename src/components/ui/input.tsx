import type { ComponentProps } from 'react';
import { cn } from './cn';
import { fieldClasses } from './field';

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return (
    <input className={cn('h-9 w-full pointer-coarse:h-11', fieldClasses, className)} {...props} />
  );
}
