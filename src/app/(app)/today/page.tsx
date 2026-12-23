import { Play } from 'lucide-react';
import type { Metadata } from 'next';
import { ThreeZoneLayout } from '@/components/layout/three-zone-layout';
import { TodayDate } from '@/components/layout/today-date';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export const metadata: Metadata = { title: 'Today · Intent' };

export default function TodayPage() {
  return (
    <ThreeZoneLayout
      goals={<EmptyState>No goals yet.</EmptyState>}
      horizon={<EmptyState>Nothing coming up.</EmptyState>}
      footer={
        <>
          <div className="flex flex-wrap items-center gap-3">
            <Button disabled aria-describedby="session-unavailable">
              <Play aria-hidden />
              Start session
            </Button>
            <p id="session-unavailable" className="text-sm text-muted-foreground">
              Sessions are not available yet.
            </p>
          </div>
          <p className="text-sm text-muted-foreground">Focused today: 0m</p>
        </>
      }
    >
      <div className="mx-auto flex max-w-2xl flex-col gap-4">
        <h1 className="flex items-baseline gap-3 text-xl font-semibold">
          Today <TodayDate />
        </h1>
        <Card className="py-12 text-center">
          <p className="text-sm text-muted-foreground">Nothing planned yet.</p>
        </Card>
      </div>
    </ThreeZoneLayout>
  );
}

function EmptyState({ children }: Readonly<{ children: string }>) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}
