'use client';

import { Settings } from 'lucide-react';
import Link from 'next/link';
import { AppShell } from '@/components/layout/app-shell';
import { Canvas } from '@/components/layout/canvas';
import { Button } from '@/components/ui/button';
import { Tooltip } from '@/components/ui/tooltip';
import { toLocalDate } from '@/domain/schedule/calendar';
import { dayMonthFormat, weekdayFormat } from '../schedule/format';
import { useNow } from '../schedule/use-now';
import { CurrentGoals } from './current-goals';
import { NowCard } from './now-card';

/** Where signing in leads: what to do now, and the goals it is for. Nothing else. */
export function HomeScreen() {
  const now = useNow();
  const today = now && toLocalDate(now);

  return (
    <AppShell
      workspace="home"
      toolbar={<h1 className="px-1 text-base font-semibold sm:sr-only">Home</h1>}
      actions={
        // There is no sidebar here to hold it.
        <Tooltip label="Settings">
          <Button asChild variant="ghost" size="icon" className="text-muted-foreground">
            <Link href="/settings" aria-label="Settings">
              <Settings aria-hidden />
            </Link>
          </Button>
        </Tooltip>
      }
    >
      <Canvas className="px-3 pt-6 short:pt-3 sm:px-6 sm:pt-14">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-8">
          <p className="flex min-h-12 flex-wrap items-baseline gap-x-3 px-1">
            {today && (
              <>
                <span className="editorial text-4xl sm:text-5xl">
                  {weekdayFormat.format(today)}
                </span>{' '}
                <span className="text-lg text-muted-foreground">
                  {dayMonthFormat.format(today)}
                </span>
              </>
            )}
          </p>
          <NowCard />
          <CurrentGoals />
        </div>
      </Canvas>
    </AppShell>
  );
}
