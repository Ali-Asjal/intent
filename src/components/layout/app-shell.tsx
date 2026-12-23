'use client';

import { PanelLeft, Settings } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { SessionDock } from '@/features/sessions/session-dock';
import { AccountSection } from './account';
import { modes, type Workspace } from './modes';
import { segmentedGroup, segmentedItem } from './segmented';
import { sidebarId, sidebarToggleId, useSidebar } from './use-sidebar';

type AppShellProps = {
  workspace: Workspace;
  /** The page title and controls on the left of the header. */
  toolbar: ReactNode;
  /** Page controls on the right, before the workspace switcher. */
  actions?: ReactNode;
  sidebar: ReactNode;
  children: ReactNode;
};

/** The frame around every workspace: header, sidebar, main area and floating dock. */
export function AppShell({ workspace, toolbar, actions, sidebar, children }: AppShellProps) {
  const { open, wideOpen, narrowOpen, toggle } = useSidebar();

  return (
    <div className="flex h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-card focus:px-3 focus:py-2"
      >
        Skip to content
      </a>

      <header className="flex flex-wrap items-center gap-x-1 gap-y-2 px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 sm:gap-x-3 sm:px-3">
        <Button
          id={sidebarToggleId}
          variant="ghost"
          size="icon"
          aria-label="Sidebar"
          aria-expanded={open}
          aria-controls={sidebarId}
          aria-keyshortcuts="Control+B Meta+B"
          title="Show or hide the sidebar (Ctrl+B)"
          onClick={toggle}
        >
          <PanelLeft aria-hidden />
        </Button>
        <span className="hidden font-display text-xl font-semibold tracking-wide sm:inline">
          Intent
        </span>
        {toolbar}
        <div className="ml-auto flex items-center justify-end gap-2 sm:gap-3">
          {actions}
          {/* On phones these move to the bar at the bottom. */}
          <nav aria-label="Workspace" className={cn(segmentedGroup, 'max-sm:hidden')}>
            {modes.map((mode) => {
              const current = workspace === mode.workspace;
              return (
                <Button
                  key={mode.href}
                  asChild
                  variant="ghost"
                  size="sm"
                  className={segmentedItem(current)}
                >
                  <Link
                    href={mode.href}
                    aria-label={mode.label}
                    title={mode.label}
                    aria-current={current ? 'page' : undefined}
                  >
                    <mode.Icon aria-hidden />
                  </Link>
                </Button>
              );
            })}
          </nav>
          <Button
            asChild
            variant="ghost"
            size="icon"
            className={cn('max-sm:hidden', workspace === 'settings' && 'bg-muted')}
          >
            <Link
              href="/settings"
              aria-label="Settings"
              title="Settings"
              aria-current={workspace === 'settings' ? 'page' : undefined}
            >
              <Settings aria-hidden />
            </Link>
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
        {/* Below 60rem the dock reaches under the sidebar, so it needs room to scroll clear. */}
        <aside
          id={sidebarId}
          aria-label="Sidebar"
          className={cn(
            'flex shrink-0 flex-col gap-6 overflow-y-auto px-4 transition-[max-height,padding,margin,visibility] duration-200 motion-reduce:transition-none md:w-64 md:pt-3 md:pb-36 min-[60rem]:pb-3',
            narrowOpen ? 'max-md:max-h-[60dvh] max-md:py-3' : 'max-md:invisible max-md:max-h-0',
            !wideOpen && 'md:invisible md:-ml-64',
          )}
        >
          {sidebar}
          <AccountSection />
        </aside>
        <main
          id="main"
          tabIndex={-1}
          // The sidebar provides the left gap while it is showing.
          className={cn(
            'min-h-0 min-w-0 flex-1 scroll-pb-36 overflow-y-auto px-2',
            wideOpen && 'md:pl-0',
          )}
        >
          {children}
        </main>
      </div>

      <SessionDock workspace={workspace} />
    </div>
  );
}
