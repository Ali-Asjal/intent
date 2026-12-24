'use client';

import { Pencil } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useState, type ReactNode } from 'react';
import { Button } from './button';

/** How each action in the menu looks: the whole width, with its icon in line with the others. */
export const actionClasses = 'w-full justify-start px-2.5 font-medium text-foreground';

type ActionMenuProps = {
  /** What the actions are for. */
  name: string;
  /** After an edit, which took the button's place. */
  autoFocus?: boolean;
  children: (close: () => void) => ReactNode;
};

/** The things that can be done with something, behind one button where there isn't room for all. */
export function ActionMenu({ name, autoFocus, children }: Readonly<ActionMenuProps>) {
  const [open, setOpen] = useState(false);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <Button
          variant="edit"
          size="icon"
          className="size-9"
          aria-label={`Edit ${name}`}
          autoFocus={autoFocus}
        >
          <Pencil aria-hidden />
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={4}
          collisionPadding={8}
          aria-label={`Actions for ${name}`}
          className="z-50 flex w-56 animate-pop-in flex-col rounded-xl border bg-raised p-1.5 shadow-float data-[state=closed]:animate-pop-out"
        >
          <p className="truncate px-2.5 pt-1 pb-1.5 text-xs text-muted-foreground">{name}</p>
          {children(() => {
            setOpen(false);
          })}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
