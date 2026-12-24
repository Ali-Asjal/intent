'use client';

import { X } from 'lucide-react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import type { ReactNode } from 'react';
import { Button } from './button';

type DialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** The ID of what to focus on closing, instead of what had focus before. */
  returnFocusTo?: string;
  children: ReactNode;
};

/** A modal window. Focus stays inside it and returns to where it was on close. */
export function Dialog({ open, onOpenChange, title, returnFocusTo, children }: DialogProps) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="animate-fade-in fixed inset-0 z-50 bg-black/60 backdrop-blur-xs" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            if (returnFocusTo === undefined) return;
            event.preventDefault();
            document.getElementById(returnFocusTo)?.focus();
          }}
          className="animate-pop-in fixed top-1/2 left-(--main-center) z-50 max-h-[90dvh] w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border bg-raised p-5 shadow-2xl max-sm:top-auto max-sm:bottom-0 max-sm:w-full max-sm:translate-y-0 max-sm:rounded-b-none max-sm:pb-[max(1.25rem,env(safe-area-inset-bottom))]"
        >
          <div className="mb-3 flex items-start justify-between gap-3">
            <DialogPrimitive.Title className="pt-0.5 text-lg font-semibold wrap-anywhere">
              {title}
            </DialogPrimitive.Title>
            <DialogPrimitive.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Close" className="size-8">
                <X aria-hidden />
              </Button>
            </DialogPrimitive.Close>
          </div>
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
