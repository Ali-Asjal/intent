'use client';

import { ChartColumn, LayoutGrid } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { Canvas } from '@/components/layout/canvas';
import { FilterList } from '@/components/layout/filter-list';
import { SidebarSection } from '@/components/layout/sidebar-section';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { isFinished } from '@/domain/sessions/session';
import { StatsPage } from '../stats/stats';
import { firstView, useStats, type StatsView } from '../stats/use-stats';
import { Gallery, galleryFilters, type GalleryFilter } from '../timelapse/gallery';
import { Studio } from '../timelapse/studio';
import { useStudioAddress } from '../timelapse/use-studio-address';
import { useSessions, useTodayStart } from './api';
import { emptyWords, periods, periodStart, sessionsSince, type Period } from './periods';

const galleryAddress = '/sessions';

const views = [
  { name: 'Gallery', address: galleryAddress, Icon: LayoutGrid },
  { name: 'Stats', address: '/sessions?view=stats', Icon: ChartColumn },
] as const;

export function SessionsScreen() {
  const view = useSearchParams().get('view') === 'stats' ? 'Stats' : 'Gallery';
  const [statsView, setStatsView] = useState(firstView);
  const stats = useStats(statsView, view === 'Stats');
  const changeStats = (changes: Partial<StatsView>) => {
    setStatsView((now) => ({ ...now, ...changes }));
  };
  const [galleryPeriod, setGalleryPeriod] = useState<Period>('All time');
  const [filter, setFilter] = useState<GalleryFilter>('All sessions');
  const today = useTodayStart();
  const sessions = useSessions(today ? undefined : null);
  const finished = (sessions.data?.sessions ?? []).filter((one) => isFinished(one.status));
  const studio = useStudioAddress(galleryAddress);

  if (studio.open !== null) {
    return (
      <Studio
        key={studio.open}
        session={finished.find((one) => one.id === studio.open) ?? null}
        loading={sessions.isPending}
        backLabel="Back to the gallery"
        onClose={studio.close}
      />
    );
  }

  return (
    <AppShell
      workspace="sessions"
      toolbar={
        <h1 className="min-w-0 truncate px-1 text-base font-semibold max-[22.5rem]:sr-only sm:sr-only">
          Sessions
        </h1>
      }
      actions={
        <div role="group" aria-label="Sessions view" className="flex">
          {views.map(({ name, address, Icon }) => (
            <Button
              key={name}
              variant="ghost"
              size="sm"
              aria-pressed={view === name}
              className={cn(
                'relative rounded-b-none text-muted-foreground after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:scale-x-0 after:rounded-full after:bg-highlight after:transition-[scale]',
                view === name && 'text-foreground after:scale-x-100',
              )}
              onClick={() => {
                window.history.replaceState(null, '', address);
              }}
            >
              <Icon aria-hidden />
              {name}
            </Button>
          ))}
        </div>
      }
      sidebar={
        view === 'Stats' ? (
          <>
            <SidebarSection title="Tag">
              <FilterList
                options={stats.tag.options}
                selected={stats.tag.selected}
                onSelect={(tag) => {
                  changeStats({ tag });
                }}
              />
            </SidebarSection>
            <SidebarSection title="Goal">
              <FilterList
                options={stats.goal.options}
                selected={stats.goal.selected}
                onSelect={(goal) => {
                  changeStats({ goal });
                }}
              />
            </SidebarSection>
          </>
        ) : (
          <>
            <SidebarSection title="Show">
              <FilterList options={galleryFilters} selected={filter} onSelect={setFilter} />
            </SidebarSection>
            <SidebarSection title="Period">
              <FilterList options={periods} selected={galleryPeriod} onSelect={setGalleryPeriod} />
            </SidebarSection>
          </>
        )
      }
    >
      <Canvas className="gap-3 px-3 pt-3">
        {view === 'Stats' ? (
          <StatsPage stats={stats} view={statsView} onView={changeStats} />
        ) : (
          <Gallery
            sessions={sessionsSince(
              finished,
              today ? periodStart(galleryPeriod, today) : undefined,
            )}
            filter={filter}
            loading={sessions.isPending}
            error={sessions.error}
            empty={emptyWords(galleryPeriod)}
            returnTo={studio.last}
            onOpen={studio.show}
          />
        )}
      </Canvas>
    </AppShell>
  );
}
