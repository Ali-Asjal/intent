'use client';

import { ArrowLeft, Play } from 'lucide-react';
import Link from 'next/link';
import { useId, useState } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { Canvas } from '@/components/layout/canvas';
import { FilterList } from '@/components/layout/filter-list';
import { SidebarSection } from '@/components/layout/sidebar-section';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toLocalDate, type LocalDate } from '@/domain/schedule/calendar';
import { isFinished, isLive } from '@/domain/sessions/session';
import { formatDuration } from '@/domain/sessions/time';
import { ErrorMessage } from '../goals/controls';
import { tagStyles } from '../stats/tags';
import { Studio } from '../timelapse/studio';
import { dateOf, focusedMs } from '../timelapse/text';
import { useStudioAddress } from '../timelapse/use-studio-address';
import { useSessions, useTodayStart } from './api';
import { emptyWords, periods, periodStart, type Period } from './periods';
import { SessionDialog } from './session-dialog';
import { SessionLog } from './session-log';
import { StartDialog } from './start-dialog';

const allTags = 'All tags';

/** Every finished session, to look back on, watch, change or delete. Reached from Settings. */
export function HistoryScreen() {
  // Either a period or dates of one's own. Choosing one lets go of the other.
  const [period, setPeriod] = useState<Period | null>('All time');
  const [dates, setDates] = useState({ from: '', to: '' });
  const [chosenTag, setChosenTag] = useState(allTags);
  const today = useTodayStart();
  const sessions = useSessions(today ? undefined : null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const studio = useStudioAddress('/settings/history');

  const all = sessions.data?.sessions ?? [];
  const finished = all.filter((session) => isFinished(session.status));
  const style = tagStyles(all);
  const tags = [...new Map(finished.map((one) => [style(one.tag).name, style(one.tag)])).values()]
    .sort((a, b) => a.order - b.order)
    .map((one) => one.name);
  // A tag whose last session has gone no longer applies.
  const tag = tags.includes(chosenTag) ? chosenTag : allTags;

  const start = period && today ? periodStart(period, today) : undefined;
  const { from, to } = period
    ? { from: start ? toLocalDate(start) : '', to: '' }
    : inOrder(dates.from, dates.to);
  const shown = finished.filter((session) => {
    const date = dateOf(session);
    return (
      (!from || date >= from) &&
      (!to || date <= to) &&
      (tag === allTags || style(session.tag).name === tag)
    );
  });
  const none =
    tag === allTags
      ? `No completed sessions ${period ? emptyWords(period) : 'on these dates'}.`
      : `No completed sessions tagged ${tag} here.`;

  if (studio.open !== null) {
    return (
      <Studio
        key={studio.open}
        session={finished.find((one) => one.id === studio.open) ?? null}
        loading={sessions.isPending}
        backLabel="Back to the history"
        onClose={studio.close}
      />
    );
  }

  return (
    <AppShell
      workspace="settings"
      toolbar={
        <>
          <Button asChild variant="ghost" size="icon">
            <Link href="/settings#sessions" aria-label="Back to settings" title="Back to settings">
              <ArrowLeft aria-hidden />
            </Link>
          </Button>
          <h1 className="text-base font-semibold">History</h1>
        </>
      }
      sidebar={
        <>
          <SidebarSection title="Period">
            <FilterList
              options={periods}
              selected={period}
              onSelect={(next) => {
                setPeriod(next);
                setDates({ from: '', to: '' });
              }}
            />
          </SidebarSection>
          <SidebarSection title="Date range">
            <DateRange
              {...dates}
              today={today && toLocalDate(today)}
              onChange={(next) => {
                setDates(next);
                setPeriod(next.from || next.to ? null : 'All time');
              }}
            />
          </SidebarSection>
          {tags.length > 1 && (
            <SidebarSection title="Tag">
              <FilterList options={[allTags, ...tags]} selected={tag} onSelect={setChosenTag} />
            </SidebarSection>
          )}
        </>
      }
    >
      <Canvas className="gap-3 px-3 pt-3">
        <Card className="mx-auto flex min-h-64 w-full max-w-3xl flex-col gap-3">
          <ErrorMessage error={sessions.error} />
          {sessions.isPending && (
            <p role="status" className="m-auto text-sm text-muted-foreground">
              Loading sessions…
            </p>
          )}
          {sessions.data && shown.length === 0 && (
            <div className="m-auto flex flex-col items-center gap-3 text-center">
              <p className="text-sm text-muted-foreground">{none}</p>
              {!all.some((session) => isLive(session.status)) && (
                <Button
                  onClick={() => {
                    setStarting(true);
                  }}
                >
                  <Play aria-hidden />
                  Start one now
                </Button>
              )}
            </div>
          )}
          {shown.length > 0 && (
            <>
              <p role="status" className="text-sm text-muted-foreground">
                {shown.length} {shown.length === 1 ? 'session' : 'sessions'},{' '}
                {formatDuration(shown.reduce((sum, one) => sum + focusedMs(one), 0))} focused
              </p>
              <SessionLog
                // From the top again when a filter changes.
                key={`${from}:${to}:${tag}`}
                sessions={shown}
                returnTo={studio.last}
                onManage={setViewing}
                onPlay={studio.show}
              />
            </>
          )}
        </Card>
      </Canvas>
      <StartDialog
        open={starting}
        onClose={() => {
          setStarting(false);
        }}
      />
      <SessionDialog
        session={all.find((session) => session.id === viewing) ?? null}
        now={sessions.dataUpdatedAt + (sessions.data?.offset ?? 0)}
        onClose={() => {
          setViewing(null);
        }}
      />
    </AppShell>
  );
}

/** Dates picked the wrong way round mean the same days. */
const inOrder = (from: string, to: string) =>
  from && to && from > to ? { from: to, to: from } : { from, to };

type Dates = { from: LocalDate; to: LocalDate };

/** The first and last day to show. Either can be left empty. */
function DateRange({
  from,
  to,
  today,
  onChange,
}: Readonly<Dates & { today: LocalDate | null; onChange: (dates: Dates) => void }>) {
  const id = useId();
  const ends = [
    { key: 'from', label: 'From', value: from },
    { key: 'to', label: 'To', value: to },
  ] as const;
  return (
    <div className="flex flex-col gap-2">
      {ends.map(({ key, label, value }) => (
        <div key={key} className="flex items-center gap-2">
          <Label htmlFor={`${id}-${key}`} className="w-10 shrink-0 text-muted-foreground">
            {label}
          </Label>
          <Input
            id={`${id}-${key}`}
            type="date"
            max={today ?? undefined}
            value={value}
            onChange={(event) => {
              onChange({ from, to, [key]: event.target.value });
            }}
          />
        </div>
      ))}
      {(from || to) && (
        <Button
          variant="ghost"
          size="sm"
          className="self-end"
          onClick={() => {
            onChange({ from: '', to: '' });
          }}
        >
          Clear dates
        </Button>
      )}
    </div>
  );
}
