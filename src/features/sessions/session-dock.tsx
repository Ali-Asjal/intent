'use client';

import { ChevronUp, Coffee, Pause, Play, Settings, VideoOff } from 'lucide-react';
import Link from 'next/link';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { modes, type Workspace } from '@/components/layout/modes';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { plannedMinutes } from '@/domain/schedule/outcome';
import { isLive } from '@/domain/sessions/session';
import { activeMsBetween, formatDuration } from '@/domain/sessions/time';
import { useRecording } from '../recording/context';
import { useToday } from '../schedule/api';
import { formatMinutes } from '../schedule/outcomes';
import { segmentsOf, useTodaySessions } from './api';
import { dockButtonId, useFocusView } from './session-provider';
import { StartDialog } from './start-dialog';
import { isResting, isTicking, readingOf, timerText } from './timer-words';
import { useTicker } from './use-ticker';

const dockButton = 'h-11 rounded-full sm:px-6 sm:text-base';

/** One side to the other: up from the bottom edge in an S, over a shallow dome, and down again. */
const bell = 'M0 100C15 100 13 8 29 3 40 0 60 0 71 3 87 8 85 100 100 100';
/** For phones, where the dome needs nearly all of the width. */
const wideBell = 'M0 100C2.5 100 1 10 6 3 20 0 80 0 94 3 99 10 97.5 100 100 100';

/** Which reasons there are for the dock to be up. */
function useRaised() {
  const [hovered, setHovered] = useState(false);
  const [held, setHeld] = useState(false);
  const [focused, setFocused] = useState(false);
  const section = useRef<HTMLElement>(null);
  const lowering = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(
    () => () => {
      clearTimeout(lowering.current);
    },
    [],
  );
  // Held up by a click or a tap, until the next one somewhere else.
  useEffect(() => {
    if (!held) return;
    const release = (event: PointerEvent) => {
      if (!section.current?.contains(event.target as Node)) setHeld(false);
    };
    document.addEventListener('pointerdown', release);
    return () => {
      document.removeEventListener('pointerdown', release);
    };
  }, [held]);

  return {
    raised: hovered || held || focused,
    toggle: () => {
      setHeld(!held);
    },
    events: {
      ref: section,
      onPointerEnter: (event: ReactPointerEvent) => {
        if (event.pointerType !== 'mouse') return;
        clearTimeout(lowering.current);
        setHovered(true);
      },
      onPointerLeave: () => {
        // Long enough to cut a corner without it dropping away.
        lowering.current = setTimeout(() => {
          setHovered(false);
        }, 250);
      },
      onFocus: (event: FocusEvent) => {
        // Focus put back here after a click is not shown, so it doesn't raise the dock either.
        if (event.target.id !== handleId && event.target.matches(':focus-visible')) {
          setFocused(true);
        }
      },
      onBlur: (event: FocusEvent) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      },
      onKeyDown: (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          setHeld(false);
          setFocused(false);
          document.getElementById(handleId)?.focus();
        } else if ((event.target as Element).id !== handleId) setFocused(true);
      },
    },
  };
}

const handleId = 'session-dock-handle';

/**
 * The session controls, in a dome that rises from the bottom edge. Only its top shows until it is
 * pointed at, clicked or reached by keyboard. On phones it is also how to move around, so there it
 * stays up.
 */
export function SessionDock({ workspace }: Readonly<{ workspace: Workspace }>) {
  const { data, today, live } = useTodaySessions();
  const { show } = useFocusView();
  const { phase } = useRecording();
  const { raised, toggle, events } = useRaised();
  const cameraStopped = ['interrupted', 'disconnected', 'storage-full', 'failed'].includes(phase);
  const [starting, setStarting] = useState(false);
  const plan = useToday();
  const planned = plan ? plannedMinutes(plan.blocks) : 0;
  const running = live?.status === 'ACTIVE';
  const now = useTicker(live !== null && isTicking(live)) + (data?.offset ?? 0);
  const focused =
    today === null
      ? 0
      : (data?.sessions ?? []).reduce(
          (total, session) =>
            total + activeMsBetween(segmentsOf(session), today.getTime(), Infinity, now),
          0,
        );

  // On either side of the main button.
  const tabs = (some: readonly (typeof modes)[number][]) =>
    some.map((mode) => (
      <TabLink
        key={mode.href}
        href={mode.href}
        label={mode.label}
        current={workspace === mode.workspace}
      >
        <mode.Icon aria-hidden />
      </TabLink>
    ));

  const reading = live && readingOf(live, now);
  const timer = reading && timerText(reading);
  const resting = reading !== null && isResting(reading);

  return (
    <>
      <section
        {...events}
        aria-label="Focus session"
        data-raised={raised}
        className="group/dock pointer-events-none absolute inset-x-0 bottom-0 z-40 mx-auto w-full whitespace-nowrap sm:w-max"
      >
        <div
          className={cn(
            'absolute bottom-0 left-1/2 h-full w-full -translate-x-1/2 transition-[width,height] duration-600 ease-spring motion-reduce:transition-none',
            // On the way down it waits for what it holds to fade, so that nothing is left outside it.
            !raised && 'sm:h-11 sm:w-80 sm:delay-100',
          )}
        >
          <Dome path={wideBell} className="sm:hidden" />
          <Dome path={bell} lit={!raised} className="max-sm:hidden" />
          <button
            id={handleId}
            type="button"
            aria-label={raised || live ? 'Session controls' : 'Start a session, session controls'}
            aria-expanded={raised}
            className={cn(
              'pointer-events-auto absolute inset-x-1/4 top-0 flex h-6 cursor-pointer items-center justify-center gap-2 rounded-t-xl text-sm font-semibold tabular-nums max-sm:hidden',
              !raised && 'h-11',
            )}
            onClick={toggle}
          >
            {!raised && !live && (
              <>
                <Play aria-hidden className="size-4 fill-highlight text-highlight" />
                Start a session
              </>
            )}
            {!raised && timer && (
              <>
                {phase === 'recording' && (
                  <span className="size-2.5 rounded-full bg-alert ring-2 ring-alert/30" />
                )}
                {cameraStopped && <VideoOff className="size-3.5" />}
                {resting && <Coffee aria-hidden className="size-4 text-highlight" />}
                <span className="text-base">{timer}</span>
              </>
            )}
            <ChevronUp
              aria-hidden
              className={cn(
                'size-4 text-highlight transition-transform duration-300 motion-reduce:transition-none',
                raised && 'rotate-180',
              )}
            />
          </button>
        </div>
        <div
          className={cn(
            'pointer-events-auto relative flex items-center justify-between gap-1 px-3 pt-2.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] origin-bottom transition-[opacity,scale] duration-200 motion-reduce:transition-none sm:gap-4 sm:px-28 sm:pt-7 sm:pb-3 @min-[60rem]/main:px-36',
            // Never moved out of the window: focus landing on it there would scroll the page.
            raised
              ? // The dome has to be around it first.
                'sm:delay-250 motion-reduce:delay-0'
              : 'sm:pointer-events-none sm:scale-95 sm:opacity-0 sm:duration-100',
          )}
        >
          {tabs(modes.slice(0, 2))}
          {live && isLive(live.status) ? (
            <Button id={dockButtonId} className={cn(dockButton, 'tabular-nums')} onClick={show}>
              {resting ? (
                <Coffee aria-hidden />
              ) : running ? (
                <Play aria-hidden />
              ) : (
                <Pause aria-hidden />
              )}
              <span className="sr-only">
                {`Return to session, ${resting ? 'on a break' : running ? 'running' : 'paused'} `}
              </span>
              {timer}
              {phase === 'recording' && (
                <>
                  <span
                    aria-hidden
                    className="size-2.5 rounded-full bg-[#c4281c] ring-2 ring-white"
                  />
                  <span className="sr-only">, camera recording</span>
                </>
              )}
              {cameraStopped && (
                <>
                  <VideoOff aria-hidden />
                  <span className="sr-only">, camera stopped</span>
                </>
              )}
            </Button>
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
          {tabs(modes.slice(2))}
          {/* Last in the sidebar on wider screens. Here a fourth evens out the bar. */}
          <TabLink href="/settings" label="Settings" current={workspace === 'settings'}>
            <Settings aria-hidden />
          </TabLink>
          {/* Good to know, but the controls come first where there isn't room for both. */}
          <p className="hidden pl-1 text-base text-muted-foreground tabular-nums @min-[46rem]/main:block">
            Focused today:{' '}
            <span className="font-semibold text-foreground">{formatDuration(focused)}</span>
            {planned > 0 && <> of {formatMinutes(planned)} planned</>}
          </p>
        </div>
      </section>
      <StartDialog
        open={starting}
        onClose={() => {
          setStarting(false);
        }}
      />
    </>
  );
}

/** The dome's outline, stretched to fit, with a light along its top that fades into the edge. */
function Dome({
  path,
  lit = false,
  className,
}: Readonly<{ path: string; lit?: boolean; className: string }>) {
  const light = useId();
  return (
    <svg
      aria-hidden
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className={cn(
        'absolute inset-0 size-full overflow-visible transition-[filter] duration-300 motion-reduce:transition-none',
        // While it is down it glows a little, so that it isn't missed.
        lit
          ? 'drop-shadow-[0_-3px_14px_color-mix(in_oklab,var(--primary)_45%,transparent)]'
          : 'drop-shadow-[0_-6px_18px_light-dark(rgb(70_54_14/0.14),rgb(0_0_0/0.6))]',
        className,
      )}
    >
      <linearGradient id={light} x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stopColor="var(--primary)" stopOpacity="0" />
        <stop offset="0.3" stopColor="var(--primary)" stopOpacity={lit ? 1 : 0.8} />
        <stop offset="0.7" stopColor="var(--primary)" stopOpacity={lit ? 1 : 0.8} />
        <stop offset="1" stopColor="var(--primary)" stopOpacity="0" />
      </linearGradient>
      {/* Only the shape itself is pointed at, not the empty corners beside it. */}
      <path
        d={`${path}Z`}
        className={cn(
          'pointer-events-auto transition-[fill] duration-300 motion-reduce:transition-none',
          lit
            ? 'fill-[color-mix(in_oklab,var(--primary)_16%,var(--background))]'
            : 'fill-background',
        )}
      />
      <path
        d={path}
        fill="none"
        stroke={`url(#${light})`}
        strokeWidth={lit ? 2 : 1.5}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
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
      className={cn(
        'h-12 min-w-0 flex-1 flex-col gap-0.5 px-0 text-[0.625rem] leading-none text-muted-foreground active:bg-muted sm:hidden pointer-coarse:h-12 [&_svg]:size-5',
        current && 'text-highlight',
      )}
    >
      <Link href={href} aria-current={current ? 'page' : undefined}>
        {children}
        {label}
      </Link>
    </Button>
  );
}
