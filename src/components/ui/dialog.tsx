'use client';

import { X } from 'lucide-react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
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
  const opener = useRef<Element | null>(null);
  // Before the window is in the page and takes the focus.
  useLayoutEffect(() => {
    if (open) opener.current = document.activeElement;
  }, [open]);

  // What it says is often gone as soon as it closes, so the last of it is kept while it fades out.
  const [kept, setKept] = useState({ title, children });
  if (open && (kept.title !== title || kept.children !== children)) setKept({ title, children });
  const shown = open ? { title, children } : kept;

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 animate-fade-in bg-scrim data-[state=closed]:animate-fade-out" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          // Nothing in it can be pressed again on its way out.
          inert={!open}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (returnFocusTo !== undefined) document.getElementById(returnFocusTo)?.focus();
            // Unless something else has it by now, such as a window that opened from this one.
            else if (document.activeElement === document.body && opener.current?.isConnected) {
              (opener.current as HTMLElement).focus();
            }
          }}
          className="fixed top-1/2 animate-pop-in data-[state=closed]:animate-pop-out left-(--main-center) z-50 max-h-[90dvh] w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain rounded-2xl border bg-raised p-5 shadow-float max-sm:top-auto max-sm:bottom-0 max-sm:w-full max-sm:translate-y-0 max-sm:animate-sheet-in max-sm:rounded-b-none max-sm:data-[state=closed]:animate-sheet-out max-sm:pb-[max(1.25rem,env(safe-area-inset-bottom))]"
        >
          {/* Stays in reach, however long the rest is. */}
          <div className="sticky -top-5 z-10 -mx-5 -mt-5 mb-1 flex items-start justify-between gap-3 bg-raised px-5 pt-5 pb-2">
            <DialogPrimitive.Title className="pt-0.5 text-lg font-semibold wrap-anywhere">
              {shown.title}
            </DialogPrimitive.Title>
            <DialogPrimitive.Close asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Close"
                className="size-8 pointer-coarse:size-10"
              >
                <X aria-hidden />
              </Button>
            </DialogPrimitive.Close>
          </div>
          {shown.children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
