'use client';

import { X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import type { ComponentProps, ReactNode } from 'react';
import { Button } from './button';
import { cn } from './cn';

export const Sheet = Dialog.Root;
export const SheetTrigger = Dialog.Trigger;

const sides = {
  left: 'left-0 border-r motion-safe:animate-slide-in-left',
  right: 'right-0 border-l motion-safe:animate-slide-in-right',
};

type SheetContentProps = Omit<ComponentProps<typeof Dialog.Content>, 'title'> & {
  side: keyof typeof sides;
  title: ReactNode;
};

export function SheetContent({ side, title, className, children, ...props }: SheetContentProps) {
  return (
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 motion-safe:animate-fade-in" />
      <Dialog.Content
        // These panels hold content, not a question, so there is no description to announce.
        aria-describedby={undefined}
        className={cn(
          'fixed inset-y-0 z-50 flex w-80 max-w-[85vw] flex-col gap-4 overflow-y-auto bg-background p-4 shadow-lg',
          sides[side],
          className,
        )}
        {...props}
      >
        <div className="flex items-center justify-between gap-2">
          <Dialog.Title className="text-sm font-semibold">{title}</Dialog.Title>
          <Dialog.Close asChild>
            <Button variant="ghost" size="icon" aria-label="Close">
              <X aria-hidden />
            </Button>
          </Dialog.Close>
        </div>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  );
}
