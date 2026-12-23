'use client';

import { Plus } from 'lucide-react';
import { useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { Canvas } from '@/components/layout/canvas';
import { FilterList } from '@/components/layout/filter-list';
import { SidebarSection } from '@/components/layout/sidebar-section';
import { Button } from '@/components/ui/button';

const statuses = ['Active', 'Paused', 'Achieved', 'Archived'] as const;

export function GoalsScreen() {
  const [status, setStatus] = useState<(typeof statuses)[number]>('Active');

  return (
    <AppShell
      workspace="goals"
      toolbar={<h1 className="sr-only">Goals</h1>}
      sidebar={
        <>
          <div className="flex flex-col gap-1">
            <Button disabled aria-describedby="new-goal-unavailable">
              <Plus aria-hidden />
              New goal
            </Button>
            <p id="new-goal-unavailable" className="text-xs text-muted-foreground">
              Goals cannot be created yet.
            </p>
          </div>
          <SidebarSection title="Filters">
            <FilterList options={statuses} selected={status} onSelect={setStatus} />
          </SidebarSection>
        </>
      }
    >
      <Canvas className="items-center justify-center pt-28">
        <p className="text-sm text-muted-foreground">No {status.toLowerCase()} goals yet.</p>
      </Canvas>
    </AppShell>
  );
}
