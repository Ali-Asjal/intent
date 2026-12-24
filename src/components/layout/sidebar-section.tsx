'use client';

import { ChevronDown } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { cn } from '@/components/ui/cn';
import { useStoredFlag } from './browser-state';

export function SidebarSection({
  title,
  collapsible = false,
  children,
}: Readonly<{ title: string; collapsible?: boolean; children: ReactNode }>) {
  const titleId = useId();
  const [open, setOpen] = useStoredFlag(`intent:section:${title}`, true);
  const shown = !collapsible || open;

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-2">
      <h2
        id={titleId}
        className="text-[0.8125rem] font-semibold tracking-normal text-muted-foreground"
      >
        {collapsible ? (
          <button
            type="button"
            aria-expanded={open}
            className="flex w-full cursor-pointer items-center justify-between rounded-md py-1 transition-colors pointer-coarse:py-2.5 hover:text-foreground"
            onClick={() => {
              setOpen(!open);
            }}
          >
            {title}
            <ChevronDown
              aria-hidden
              className={cn(
                'size-4 text-muted-foreground transition-[rotate] motion-reduce:transition-none',
                !open && '-rotate-90',
              )}
            />
          </button>
        ) : (
          title
        )}
      </h2>
      {shown && children}
    </section>
  );
}
