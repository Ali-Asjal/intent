import type { ComponentProps } from 'react';
import { cn } from '@/components/ui/cn';

/**
 * The surface a workspace draws on. It runs to the bottom edge of the window, and its bottom
 * padding lets the last content scroll clear of the floating dock.
 */
export function Canvas({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex min-h-full animate-fade-in flex-col rounded-t-xl border border-b-0 bg-card pb-36',
        className,
      )}
      {...props}
    />
  );
}
