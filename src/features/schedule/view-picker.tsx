'use client';

import { Check, ChevronDown } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Button } from '@/components/ui/button';

export const views = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
] as const;

export type View = (typeof views)[number]['value'];

/** A menu that opens on hover, and by click or keyboard like any other. */
export function ViewPicker({
  view,
  onChange,
}: Readonly<{ view: View; onChange: (view: View) => void }>) {
  const [open, setOpen] = useState(false);
  const hovered = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const closing = useRef<ReturnType<typeof setTimeout>>(undefined);
  const label = views.find((one) => one.value === view)?.label ?? '';

  useEffect(
    () => () => {
      clearTimeout(closing.current);
    },
    [],
  );

  function enter(event: PointerEvent) {
    if (event.pointerType !== 'mouse') return;
    clearTimeout(closing.current);
    if (!open) {
      hovered.current = true;
      setOpen(true);
    }
  }

  function leave(event: PointerEvent) {
    if (event.pointerType !== 'mouse' || !hovered.current) return;
    // Time to cross the gap between the button and the menu.
    closing.current = setTimeout(() => {
      setOpen(false);
    }, 200);
  }

  return (
    <DropdownMenu.Root
      modal={false}
      open={open}
      onOpenChange={(next) => {
        clearTimeout(closing.current);
        if (next) hovered.current = false;
        setOpen(next);
      }}
    >
      <DropdownMenu.Trigger asChild>
        <Button
          ref={trigger}
          variant="outline"
          size="sm"
          aria-label={`${label} view`}
          onPointerEnter={enter}
          onPointerLeave={leave}
          onPointerDown={(event) => {
            // A click on a menu that hovering opened keeps it open.
            if (open && hovered.current) {
              event.preventDefault();
              hovered.current = false;
            }
          }}
        >
          <span className="max-sm:hidden">{label}</span>
          <span className="sm:hidden">{label.charAt(0)}</span>
          <ChevronDown aria-hidden />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={4}
          onPointerEnter={enter}
          onPointerLeave={leave}
          onInteractOutside={(event) => {
            // The button decides for itself whether a click on it closes the menu.
            if (trigger.current?.contains(event.target as Node)) event.preventDefault();
          }}
          onCloseAutoFocus={(event) => {
            if (hovered.current) event.preventDefault();
          }}
          className="animate-pop-in z-50 min-w-32 rounded-lg border bg-raised p-1 shadow-xl"
        >
          <DropdownMenu.RadioGroup
            value={view}
            onValueChange={(value) => {
              const found = views.find((one) => one.value === value);
              if (found) onChange(found.value);
            }}
          >
            {views.map((one) => (
              <DropdownMenu.RadioItem
                key={one.value}
                value={one.value}
                className="flex cursor-pointer items-center justify-between gap-4 rounded px-2 py-1.5 text-sm outline-none data-highlighted:bg-muted"
              >
                {one.label}
                <DropdownMenu.ItemIndicator>
                  <Check aria-hidden className="size-4" />
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
