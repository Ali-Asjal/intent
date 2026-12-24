'use client';

import { Tooltip as TooltipPrimitive } from 'radix-ui';
import type { ReactElement } from 'react';

type TooltipProps = {
  label: string;
  /** A shortcut that does the same. */
  keys?: string;
  side?: 'top' | 'bottom';
  /** One button or link. It needs an accessible name of its own. */
  children: ReactElement;
};

/** Names an icon that is pointed at or reached by keyboard. */
export function Tooltip({ label, keys, side = 'bottom', children }: Readonly<TooltipProps>) {
  return (
    <TooltipPrimitive.Provider delayDuration={450} skipDelayDuration={200} disableHoverableContent>
      <TooltipPrimitive.Root>
        {/* It repeats the name, so a screen reader isn't told of it twice. */}
        <TooltipPrimitive.Trigger asChild aria-describedby={undefined}>
          {children}
        </TooltipPrimitive.Trigger>
        <TooltipPrimitive.Portal>
          <TooltipPrimitive.Content
            side={side}
            sideOffset={6}
            collisionPadding={8}
            className="pointer-events-none z-50 flex animate-pop-in items-center gap-2 rounded-md bg-foreground px-2 py-1 text-xs font-medium text-background data-[state=closed]:animate-pop-out"
          >
            {label}
            {keys && <kbd className="font-sans font-normal opacity-65">{keys}</kbd>}
          </TooltipPrimitive.Content>
        </TooltipPrimitive.Portal>
      </TooltipPrimitive.Root>
    </TooltipPrimitive.Provider>
  );
}
