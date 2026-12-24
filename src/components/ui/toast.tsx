'use client';

import { X } from 'lucide-react';
import { Toast as ToastPrimitive } from 'radix-ui';
import { createContext, use, useCallback, useRef, useState, type ReactNode } from 'react';
import { Button } from './button';

type ToastContent = {
  message: string;
  /** Something is wrong, so it is read out at once. */
  urgent?: boolean;
  action?: { label: string; onSelect: () => void };
  /** Called once it is gone, whether or not the action was used. */
  onClose?: () => void;
};

type Toaster = { show: (toast: ToastContent) => void; dismiss: () => void };

const ToastContext = createContext<Toaster | null>(null);

export function useToast() {
  const toaster = use(ToastContext);
  if (!toaster) throw new Error('useToast needs a ToastProvider.');
  return toaster;
}

/** Long enough to read and reach the action. It waits while pointed at or focused. */
const duration = 8000;

/** Short messages above the dock, one at a time. */
export function ToastProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [toast, setToast] = useState<(ToastContent & { id: number }) | null>(null);
  const current = useRef<(ToastContent & { id: number }) | null>(null);
  const count = useRef(0);

  const replace = useCallback((next: ToastContent | null) => {
    const last = current.current;
    count.current += 1;
    current.current = next && { ...next, id: count.current };
    setToast(current.current);
    last?.onClose?.();
  }, []);
  const [toaster] = useState<Toaster>(() => ({
    show: replace,
    dismiss: () => {
      replace(null);
    },
  }));

  return (
    <ToastContext value={toaster}>
      <ToastPrimitive.Provider duration={duration} swipeDirection="down">
        {children}
        {toast && (
          <ToastPrimitive.Root
            key={toast.id}
            type={toast.urgent ? 'foreground' : 'background'}
            onOpenChange={(open) => {
              if (!open && current.current?.id === toast.id) replace(null);
            }}
            className="animate-pop-in flex items-center gap-2 rounded-xl border bg-raised py-2 pr-2 pl-4 text-sm shadow-float"
          >
            <ToastPrimitive.Description className="min-w-0 flex-1 wrap-anywhere">
              {toast.message}
            </ToastPrimitive.Description>
            {toast.action && (
              <ToastPrimitive.Action asChild altText={`${toast.action.label}, in the calendar`}>
                <Button variant="ghost" size="sm" onClick={toast.action.onSelect}>
                  {toast.action.label}
                </Button>
              </ToastPrimitive.Action>
            )}
            <ToastPrimitive.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Dismiss" className="size-8">
                <X aria-hidden />
              </Button>
            </ToastPrimitive.Close>
          </ToastPrimitive.Root>
        )}
        <ToastPrimitive.Viewport className="fixed bottom-24 left-(--main-center) z-50 w-[min(26rem,calc(100vw-1rem))] -translate-x-1/2 outline-none sm:bottom-36" />
      </ToastPrimitive.Provider>
    </ToastContext>
  );
}
