import { GalleryVerticalEnd, Play } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';

export function SessionDock({ onSessions }: Readonly<{ onSessions: boolean }>) {
  return (
    <section
      aria-label="Focus session"
      className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full border bg-card/80 py-1.5 pr-4 pl-1.5 whitespace-nowrap shadow-xl shadow-black/15 backdrop-blur-md sm:gap-2 dark:shadow-black/60"
    >
      {/* The wrapper carries the tooltip because a disabled button gets no pointer events. */}
      <span title="Sessions cannot be started yet.">
        <Button disabled aria-describedby="start-unavailable" className="rounded-full">
          <Play aria-hidden />
          Start session
        </Button>
      </span>
      <span id="start-unavailable" className="sr-only">
        Sessions cannot be started yet.
      </span>
      <Button asChild variant="ghost" className={cn('rounded-full px-3', onSessions && 'bg-muted')}>
        <Link href="/sessions" aria-current={onSessions ? 'page' : undefined}>
          <GalleryVerticalEnd aria-hidden />
          Sessions
        </Link>
      </Button>
      <p className="pl-1 text-sm text-muted-foreground">
        <span className="sr-only sm:not-sr-only">Focused today: </span>0m
      </p>
    </section>
  );
}
