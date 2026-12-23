'use client';

import { useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { Canvas } from '@/components/layout/canvas';
import { FilterList } from '@/components/layout/filter-list';
import { SidebarSection } from '@/components/layout/sidebar-section';
import { Card } from '@/components/ui/card';

const periods = ['This week', 'This month', 'All time'] as const;

export function SessionsScreen() {
  const [period, setPeriod] = useState<(typeof periods)[number]>('This week');

  return (
    <AppShell
      workspace="sessions"
      toolbar={<h1 className="text-base font-semibold">Sessions</h1>}
      sidebar={
        <>
          <SidebarSection title="Filters">
            <FilterList options={periods} selected={period} onSelect={setPeriod} />
          </SidebarSection>
          <SidebarSection title="Time by goal">
            <p className="text-sm text-muted-foreground">No focused time yet.</p>
          </SidebarSection>
          <SidebarSection title="This week">
            <dl className="grid grid-cols-[1fr_auto] gap-y-1 text-sm">
              <dt className="text-muted-foreground">Focused</dt>
              <dd>0m</dd>
              <dt className="text-muted-foreground">Sessions</dt>
              <dd>0</dd>
            </dl>
          </SidebarSection>
        </>
      }
    >
      <Canvas className="gap-3 px-3 pt-3 lg:grid lg:grid-cols-[2fr_1fr] lg:items-start">
        <Placeholder title="Timelapse gallery">No timelapses yet.</Placeholder>
        <Placeholder title="Focus analytics">No sessions to analyse yet.</Placeholder>
      </Canvas>
    </AppShell>
  );
}

function Placeholder({ title, children }: Readonly<{ title: string; children: string }>) {
  return (
    <Card className="flex min-h-64 flex-col gap-2">
      <h2 className="text-sm font-semibold">{title}</h2>
      <p className="m-auto text-sm text-muted-foreground">{children}</p>
    </Card>
  );
}
