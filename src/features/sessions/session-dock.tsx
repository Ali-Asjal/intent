'use client';

import { ChevronUp, GalleryVerticalEnd, Pause, Play, Settings } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { useMediaQuery } from '@/components/layout/browser-state';
import { modes, type Workspace } from '@/components/layout/modes';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { blockToStart, plannedMinutes } from '@/domain/schedule/outcome';
import { isLive } from '@/domain/sessions/session';
import { activeMs, activeMsBetween, formatDuration, formatTimer } from '@/domain/sessions/time';
import { useToday } from '../schedule/api';
import { formatMinutes } from '../schedule/outcomes';
import { sessionOnBlock } from '../schedule/session-on-block';
import { segmentsOf, useTodaySessions } from './api';
import { dockButtonId, useFocusView } from './session-provider';
import { StartButton } from './start-button';
import { StartDialog } from './start-dialog';
import { useTicker } from './use-ticker';

const dockButton = 'h-11 rounded-full sm:h-12 sm:px-6 sm:text-base';

/** The floating bar. On phones it is also how to move around. */
export function SessionDock({ workspace }: Readonly<{ workspace: Workspace }>) {
  const onSessions = workspace === 'sessions';
  const { data, today, live } = useTodaySessions();
  const { show } = useFocusView();
  const [starting, setStarting] = useState(false);
  const plan = useToday();
  // On a phone there is no room for its name, so there the start dialog lists it first.
  const wide = useMediaQuery('(min-width: 40rem)', true);
  const block = wide && plan && !live ? blockToStart(plan.blocks, plan.now) : null;
  const planned = plan ? plannedMinutes(plan.blocks) : 0;
  const running = live?.status === 'ACTIVE';
  const now = useTicker(running) + (data?.offset ?? 0);
  const focused =
    today === null
      ? 0
      : (data?.sessions ?? []).reduce(
          (total, session) =>
            total + activeMsBetween(segmentsOf(session), today.getTime(), Infinity, now),
          0,
        );

  return (
    <section
      aria-label="Focus session"
      className="fixed inset-x-2 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 flex items-center justify-between gap-1 rounded-3xl border-2 border-primary/60 bg-raised/95 p-2 whitespace-nowrap shadow-2xl shadow-black/40 backdrop-blur-md sm:inset-x-auto sm:bottom-14 sm:left-1/2 sm:w-max sm:-translate-x-1/2 sm:justify-start sm:gap-3 sm:rounded-full sm:py-2.5 sm:pr-7 sm:pl-2.5"
    >
      {modes.map((mode) => (
        <TabLink
          key={mode.href}
          href={mode.href}
          label={mode.label}
          current={workspace === mode.workspace}
        >
          <mode.Icon aria-hidden />
        </TabLink>
      ))}
      {live && isLive(live.status) ? (
        <Button id={dockButtonId} className={cn(dockButton, 'tabular-nums')} onClick={show}>
          {running ? <Play aria-hidden /> : <Pause aria-hidden />}
          <span className="sr-only">
            {running ? 'Return to session, running ' : 'Return to session, paused '}
          </span>
          {formatTimer(activeMs(segmentsOf(live), now))}
        </Button>
      ) : block && plan ? (
        <div className="flex items-center">
          <StartButton
            id={dockButtonId}
            className={cn(dockButton, 'rounded-r-none sm:pr-4')}
            sessionOn={sessionOnBlock(block, plan.now)}
          >
            <span className="max-w-56 truncate">Start: {block.title}</span>
          </StartButton>
          <Button
            className="h-11 rounded-l-none rounded-r-full border-l border-primary-foreground/30 px-3 sm:h-12"
            aria-label="Start something else"
            title="Start something else"
            onClick={() => {
              setStarting(true);
            }}
          >
            <ChevronUp aria-hidden />
          </Button>
        </div>
      ) : (
        <Button
          id={dockButtonId}
          className={dockButton}
          disabled={!data}
          onClick={() => {
            setStarting(true);
          }}
        >
          <Play aria-hidden />
          <span>
            Start<span className="max-sm:sr-only"> session</span>
          </span>
        </Button>
      )}
      <Button
        asChild
        variant="ghost"
        className={cn(dockButton, 'px-3 sm:px-5', onSessions && 'bg-muted')}
      >
        <Link href="/sessions" aria-current={onSessions ? 'page' : undefined}>
          <GalleryVerticalEnd aria-hidden />
          <span className="max-sm:sr-only">Sessions</span>
        </Link>
      </Button>
      <p className="text-sm text-muted-foreground tabular-nums max-[22rem]:sr-only sm:pl-1 sm:text-base">
        <span className="sr-only sm:not-sr-only sm:whitespace-nowrap">Focused today: </span>
        <span className="font-semibold text-foreground">{formatDuration(focused)}</span>
        {planned > 0 && (
          <span className="max-sm:sr-only"> of {formatMinutes(planned)} planned</span>
        )}
      </p>
      <TabLink href="/settings" label="Settings" current={workspace === 'settings'}>
        <Settings aria-hidden />
      </TabLink>
      <StartDialog
        open={starting}
        onClose={() => {
          setStarting(false);
        }}
      />
    </section>
  );
}

/** A workspace link in the bar, shown only on phones. Wider screens have them in the header. */
function TabLink({
  href,
  label,
  current,
  children,
}: Readonly<{ href: string; label: string; current: boolean; children: ReactNode }>) {
  return (
    <Button
      asChild
      variant="ghost"
      size="icon"
      className={cn('size-11 rounded-full sm:hidden', current && 'bg-muted text-primary')}
    >
      <Link href={href} aria-label={label} aria-current={current ? 'page' : undefined}>
        {children}
      </Link>
    </Button>
  );
}
