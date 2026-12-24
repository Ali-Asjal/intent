'use client';

import { Check, ChevronDown, type LucideIcon } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Button } from './button';
import { cn } from './cn';

type ChoiceMenuProps<Value extends string> = {
  /** What is being chosen, such as `view` in `Day view`. */
  noun: string;
  value: Value;
  options: readonly {
    value: Value;
    label: string;
    /** Shown on phones, and beside the name in the menu. Without one, its first letter is. */
    Icon?: LucideIcon;
    /** For one that makes no difference on some screens. */
    className?: string;
  }[];
  onChange: (value: Value) => void;
};

/** A menu that opens on hover, and by click or keyboard like any other. */
export function ChoiceMenu<Value extends string>({
  noun,
  value,
  options,
  onChange,
}: Readonly<ChoiceMenuProps<Value>>) {
  const [open, setOpen] = useState(false);
  const hovered = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const closing = useRef<ReturnType<typeof setTimeout>>(undefined);
  const chosen = options.find((one) => one.value === value);
  const label = chosen?.label ?? '';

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
          className="max-[22.5rem]:gap-1 max-[22.5rem]:px-2"
          aria-label={`${label} ${noun}`}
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
          {chosen?.Icon && <chosen.Icon aria-hidden />}
          <span className="max-sm:hidden">{label}</span>
          {!chosen?.Icon && <span className="sm:hidden">{label.charAt(0)}</span>}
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
          className="z-50 min-w-32 animate-pop-in rounded-lg border bg-raised p-1 shadow-float data-[state=closed]:animate-pop-out"
        >
          <DropdownMenu.RadioGroup
            value={value}
            onValueChange={(next) => {
              const found = options.find((one) => one.value === next);
              if (found) onChange(found.value);
            }}
          >
            {options.map((one) => (
              <DropdownMenu.RadioItem
                key={one.value}
                value={one.value}
                className={cn(
                  'flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none data-highlighted:bg-muted pointer-coarse:min-h-11',
                  one.className,
                )}
              >
                {one.Icon && <one.Icon aria-hidden className="size-4 text-muted-foreground" />}
                {one.label}
                <span className="ml-auto flex size-4 pl-0">
                  <DropdownMenu.ItemIndicator>
                    <Check aria-hidden className="size-4 text-highlight" />
                  </DropdownMenu.ItemIndicator>
                </span>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
