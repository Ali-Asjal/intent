'use client';

import { ArrowRight, Play } from 'lucide-react';
import Link from 'next/link';
import { useId, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/components/ui/cn';
import type { Block } from '@/contracts/blocks';
import { agendaOf, type Agenda } from '@/domain/schedule/agenda';
import { goalColorClasses } from '../goals/colors';
import { useToday } from '../schedule/api';
import { shownColor } from '../schedule/block-style';
import { keyOf } from '../schedule/requests';
import { sessionOnBlock } from '../schedule/session-on-block';
import { useTodaySessions } from '../sessions/api';
import { useFocusView } from '../sessions/session-provider';
import { StartButton } from '../sessions/start-button';
import { StartDialog } from '../sessions/start-dialog';
import { useTimeFormat } from '../settings/use-clock';
import { LoadProblem } from './load-problem';

const headings: Record<Agenda<Block>['state'], string> = {
  now: 'Now',
  next: 'Next today',
  anytime: 'Today',
};

/** The one thing to do now: the running session, else what the plan says, else making a plan. */
export function NowCard() {
  const today = useToday();
  const sessions = useTodaySessions();
  const { show } = useFocusView();
  const { formatTime, timeRange } = useTimeFormat();
  const { live } = sessions;

  if (live) {
    return (
      <Frame heading="In session" title={live.title}>
        <Button onClick={show}>
          <Play aria-hidden />
          Return to session
        </Button>
      </Frame>
    );
  }

  // Waits for the sessions too, so that a running one never turns up a moment late.
  if (!today || today.isPending || sessions.isPending) {
    return (
      <Card className="flex min-h-40 items-center justify-center">
        <p role="status" className="text-sm text-muted-foreground">
          Loading today…
        </p>
      </Card>
    );
  }

  const agenda = agendaOf(today.blocks, today.now);
  const error = today.error ?? sessions.error;
  if (error && !agenda) return <LoadProblem error={error} keys={['blocks', 'sessions']} />;
  if (!agenda) return <NothingPlanned over={today.blocks.length > 0} />;

  const { state, block, then } = agenda;
  return (
    <>
      {error && <LoadProblem error={error} keys={['blocks', 'sessions']} />}
      <Frame
        heading={headings[state]}
        time={timeRange(block.startMinute, block.durationMin)}
        title={block.title}
        fill={goalColorClasses[shownColor(block)]}
        then={
          then && (
            <>
              {then.startMinute === null
                ? 'All day: '
                : `Then at ${formatTime(then.startMinute)}: `}
              <span className="text-foreground">{then.title}</span>
            </>
          )
        }
      >
        {/* An event is only somewhere to be. */}
        {block.kind !== 'EVENT' && (
          <StartButton key={keyOf(block)} sessionOn={sessionOnBlock(block, today.now)}>
            Start session
          </StartButton>
        )}
        <CalendarLink>Open calendar</CalendarLink>
      </Frame>
    </>
  );
}

type FrameProps = {
  heading: string;
  time?: string;
  title: string;
  /** The colour of what it shows. */
  fill?: string;
  then?: ReactNode;
  /** What can be done about it. */
  children: ReactNode;
};

function Frame({ heading, time, title, fill = 'bg-primary', then, children }: FrameProps) {
  const headingId = useId();
  return (
    <Card
      role="region"
      aria-labelledby={headingId}
      className="relative flex flex-col gap-5 overflow-hidden p-5 pl-6 sm:p-7 sm:pl-8"
    >
      <span aria-hidden className={cn('absolute inset-y-0 left-0 w-1.5', fill)} />
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
          <h2 id={headingId} className="font-semibold text-highlight">
            {heading}
          </h2>
          {time && <p className="text-muted-foreground tabular-nums">{time}</p>}
        </div>
        <p className="text-2xl leading-tight font-semibold wrap-anywhere sm:text-3xl">{title}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
      {then && <p className="border-t pt-4 text-sm wrap-anywhere text-muted-foreground">{then}</p>}
    </Card>
  );
}

/** For a new account, a free day, or one whose plan is over. */
function NothingPlanned({ over }: Readonly<{ over: boolean }>) {
  const [starting, setStarting] = useState(false);
  const headingId = useId();
  return (
    <Card
      role="region"
      aria-labelledby={headingId}
      className="flex flex-col items-start gap-5 p-5 sm:p-7"
    >
      <div className="flex flex-col gap-1.5">
        <h2 id={headingId} className="text-2xl leading-tight font-semibold sm:text-3xl">
          {over ? 'Nothing more planned today' : 'Nothing planned today'}
        </h2>
        <p className="text-sm text-muted-foreground">
          Start on something now, or set aside time for it in the calendar.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          onClick={() => {
            setStarting(true);
          }}
        >
          <Play aria-hidden />
          Start a session
        </Button>
        <CalendarLink>Plan today</CalendarLink>
      </div>
      <StartDialog
        open={starting}
        onClose={() => {
          setStarting(false);
        }}
      />
    </Card>
  );
}

function CalendarLink({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <Button asChild variant="ghost" className="px-2 sm:px-4">
      <Link href="/today">
        {children}
        <ArrowRight aria-hidden />
      </Link>
    </Button>
  );
}
