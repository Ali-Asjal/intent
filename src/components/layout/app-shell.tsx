'use client';

import { Menu, PanelLeft, X } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { Logo } from '@/components/ui/logo';
import { Tooltip } from '@/components/ui/tooltip';
import { SessionDock } from '@/features/sessions/session-dock';
import { AccountSection } from './account';
import { modes, type Workspace } from './modes';
import { segmentedGroup, segmentedItem } from './segmented';
import { sidebarId, sidebarToggleId, useSidebar } from './use-sidebar';
import { useSwipe } from './use-swipe';

type AppShellProps = {
  workspace: Workspace;
  /** The page title and controls, on the left of the header. */
  toolbar: ReactNode;
  /** How the page is viewed, on the right before the workspaces. */
  actions?: ReactNode;
  /** Left out by a view that needs the whole width. */
  sidebar?: ReactNode;
  children: ReactNode;
};

/** The frame around every workspace: header, sidebar, main area and the dock at its foot. */
export function AppShell({ workspace, toolbar, actions, sidebar, children }: AppShellProps) {
  const { open, wideOpen, narrowOpen, toggle, dismiss } = useSidebar();
  const swipe = useSwipe((direction) => {
    if (direction === -1) dismiss();
  });

  return (
    <div className="flex h-dvh flex-col pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-card focus:px-3 focus:py-2"
      >
        Skip to content
      </a>

      <header className="flex items-center gap-x-1 gap-y-2 px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 short:pt-[max(0.25rem,env(safe-area-inset-top))] short:pb-1 sm:flex-wrap sm:gap-x-3 sm:px-3">
        {sidebar && (
          <Tooltip label={open ? 'Hide the sidebar' : 'Show the sidebar'} keys="Ctrl+B">
            <Button
              id={sidebarToggleId}
              variant="ghost"
              size="icon"
              aria-label="Sidebar"
              aria-expanded={open}
              aria-controls={sidebarId}
              aria-keyshortcuts="Control+B Meta+B"
              onClick={toggle}
            >
              {/* A panel beside the canvas, or a menu that opens over it. */}
              <PanelLeft aria-hidden className="max-lg:hidden" />
              {narrowOpen ? (
                <X aria-hidden className="lg:hidden" />
              ) : (
                <Menu aria-hidden className="lg:hidden" />
              )}
            </Button>
          </Tooltip>
        )}
        <Logo className="hidden size-8 md:block" line={32} />
        {toolbar}
        <div className="ml-auto flex shrink-0 items-center justify-end gap-2 sm:gap-3">
          {actions}
          {/* On phones these move to the bar at the bottom. */}
          <nav aria-label="Workspace" className={cn(segmentedGroup, 'max-sm:hidden')}>
            {modes.map((mode) => {
              const current = workspace === mode.workspace;
              return (
                <Tooltip key={mode.href} label={mode.label}>
                  <Button
                    asChild
                    variant="ghost"
                    size="sm"
                    className={cn(segmentedItem(current), current && 'text-highlight')}
                  >
                    <Link
                      href={mode.href}
                      aria-label={mode.label}
                      aria-current={current ? 'page' : undefined}
                    >
                      <mode.Icon aria-hidden />
                    </Link>
                  </Button>
                </Tooltip>
              );
            })}
          </nav>
        </div>
      </header>

      <div className="group/body relative flex min-h-0 flex-1 overflow-hidden">
        {sidebar && (
          <div
            aria-hidden
            className={cn(
              'absolute inset-0 z-50 bg-scrim transition-opacity group-has-data-dragging/body:opacity-0 lg:hidden',
              !narrowOpen && 'pointer-events-none opacity-0',
            )}
            onClick={dismiss}
          />
        )}
        {sidebar && (
          <aside
            id={sidebarId}
            aria-label="Sidebar"
            data-wide-open={wideOpen}
            className={cn(
              'flex shrink-0 flex-col gap-6 touch-pan-y overflow-y-auto overscroll-contain px-4 pt-3 transition-[translate,margin,visibility] duration-300 ease-smooth motion-reduce:transition-none lg:w-64',
              'max-lg:absolute max-lg:inset-y-0 max-lg:left-0 max-lg:z-50 max-lg:w-[min(20rem,calc(100%-3rem))] max-lg:rounded-r-2xl max-lg:border-r max-lg:bg-background max-lg:shadow-float',
              narrowOpen
                ? // Out of the way while something from it is dragged onto the canvas.
                  'max-lg:has-data-dragging:-translate-x-full'
                : 'max-lg:invisible max-lg:-translate-x-full',
              !wideOpen && 'lg:invisible lg:-ml-64',
            )}
            // The drawer covers what a choice in it changes, so making one puts it away.
            onClick={(event) => {
              if ((event.target as Element).closest('[data-dismiss]')) dismiss();
            }}
            {...swipe}
          >
            {sidebar}
            <AccountSection onSettings={workspace === 'settings'} />
          </aside>
        )}
        <div
          className="@container/main relative flex min-h-0 min-w-0 flex-1 flex-col"
          inert={narrowOpen}
        >
          <main
            id="main"
            tabIndex={-1}
            // The sidebar provides the left gap while it is showing.
            className={cn(
              'min-h-0 min-w-0 flex-1 scroll-pb-36 overflow-y-auto overscroll-contain px-2',
              sidebar && wideOpen && 'lg:pl-0',
            )}
          >
            {children}
          </main>
          <SessionDock workspace={workspace} />
        </div>
      </div>
    </div>
  );
}
