import { CalendarClock, Target } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';

type ThreeZoneLayoutProps = {
  goals: ReactNode;
  horizon: ReactNode;
  footer: ReactNode;
  children: ReactNode;
};

/** Goals, the main column and the horizon. Below `lg` the side zones open as panels. */
export function ThreeZoneLayout({ goals, horizon, footer, children }: ThreeZoneLayoutProps) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-card focus:px-3 focus:py-2"
      >
        Skip to content
      </a>

      <header className="flex items-center justify-between gap-2 border-b px-4 py-2">
        <span className="font-semibold">Intent</span>
        <div className="flex gap-2 lg:hidden">
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="sm">
                <Target aria-hidden />
                Goals
              </Button>
            </SheetTrigger>
            <SheetContent side="left" title="Goals">
              {goals}
            </SheetContent>
          </Sheet>
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="sm">
                <CalendarClock aria-hidden />
                Horizon
              </Button>
            </SheetTrigger>
            <SheetContent side="right" title="Horizon">
              {horizon}
            </SheetContent>
          </Sheet>
        </div>
      </header>

      <div className="grid flex-1 grid-cols-1 lg:grid-cols-[16rem_minmax(0,1fr)_16rem]">
        <SideZone id="goals-heading" title="Goals" className="border-r">
          {goals}
        </SideZone>
        <main id="main" tabIndex={-1} className="p-4 lg:p-6">
          {children}
        </main>
        <SideZone id="horizon-heading" title="Horizon" className="border-l">
          {horizon}
        </SideZone>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3">
        {footer}
      </footer>
    </div>
  );
}

type SideZoneProps = {
  id: string;
  title: string;
  className: string;
  children: ReactNode;
};

function SideZone({ id, title, className, children }: SideZoneProps) {
  return (
    <aside aria-labelledby={id} className={`hidden flex-col gap-4 p-4 lg:flex ${className}`}>
      <h2 id={id} className="text-sm font-semibold">
        {title}
      </h2>
      {children}
    </aside>
  );
}
