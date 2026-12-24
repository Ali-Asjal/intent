'use client';

import { Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import type { Session } from '@/contracts/sessions';
import { formatDuration } from '@/domain/sessions/time';
import { editedMs, uneditedFor } from '@/domain/timelapse/edit';
import { ErrorMessage } from '../goals/controls';
import { dayFormat } from '../schedule/format';
import { usePages } from '../use-pages';
import { usePoster } from './api';
import { useClips, type Clips, type SessionFootage } from './clips';
import { formatClip } from './format';
import { dateOf, focusedMs } from './text';
import { useRenderJob } from './timelapse-provider';

export const galleryFilters = ['All sessions', 'With a timelapse', 'Without one'] as const;
export type GalleryFilter = (typeof galleryFilters)[number];

type GalleryProps = {
  sessions: Session[];
  filter: GalleryFilter;
  loading: boolean;
  error: Error | null;
  empty: string;
  /** The session just closed, which takes the focus back. */
  returnTo: string | null;
  onOpen: (sessionId: string) => void;
};

/** Every finished session, with a picture of the ones that have footage here. */
export function Gallery({
  sessions,
  filter,
  loading,
  error,
  empty,
  returnTo,
  onOpen,
}: Readonly<GalleryProps>) {
  const clips = useClips();

  if (loading || clips.isPending) {
    return (
      <p role="status" className="m-auto text-sm text-muted-foreground">
        Loading sessions…
      </p>
    );
  }
  const shown = sessions.filter(({ id }) => {
    if (filter === 'All sessions') return true;
    const { clip, capture, elsewhere } = clips.of(id);
    const recorded = clip !== null || (capture?.frameCount ?? 0) > 0 || elsewhere;
    return recorded === (filter === 'With a timelapse');
  });
  if (shown.length === 0) {
    return (
      <Card className="flex min-h-64 flex-col items-center justify-center gap-2 text-center">
        <ErrorMessage error={error} />
        <p className="text-sm text-muted-foreground">
          {sessions.length === 0
            ? `No completed sessions ${empty}.`
            : 'No sessions like that here.'}
        </p>
        <p className="text-sm text-muted-foreground">
          Start one with recording to get a timelapse of it.
        </p>
      </Card>
    );
  }
  return (
    <>
      <ErrorMessage error={error ?? clips.error} />
      <Cards sessions={shown} clips={clips} returnTo={returnTo} onOpen={onOpen} />
    </>
  );
}

const pageSize = 48;

function Cards({
  sessions,
  clips,
  returnTo,
  onOpen,
}: Readonly<Pick<GalleryProps, 'sessions' | 'returnTo' | 'onOpen'> & { clips: Clips }>) {
  const { count, left, more } = usePages(
    sessions.length,
    pageSize,
    sessions.findIndex((session) => session.id === returnTo),
  );
  return (
    <>
      <ul
        aria-label="Gallery"
        className="grid grid-cols-2 gap-x-3 gap-y-5 md:grid-cols-[repeat(auto-fill,minmax(14rem,1fr))]"
      >
        {sessions.slice(0, count).map((session) => {
          const footage = clips.of(session.id);
          return (
            <SessionCard
              // A new clip brings a new picture.
              key={`${session.id}:${footage.clip?.id ?? ''}`}
              session={session}
              footage={footage}
              focused={session.id === returnTo}
              onOpen={() => {
                onOpen(session.id);
              }}
            />
          );
        })}
      </ul>
      {left > 0 && (
        <Button variant="outline" size="sm" className="self-center" onClick={more}>
          Show more ({left} left)
        </Button>
      )}
    </>
  );
}

type SessionCardProps = {
  session: Session;
  footage: SessionFootage;
  focused: boolean;
  onOpen: () => void;
};

function SessionCard({ session, footage, focused, onOpen }: Readonly<SessionCardProps>) {
  const { clip, capture, elsewhere } = footage;
  const poster = usePoster(session.id, clip?.poster ?? null, capture?.frameCount ?? 0);
  const job = useRenderJob(session.id);
  const length =
    clip?.times &&
    formatClip(editedMs(clip.times.length, capture?.edit ?? uneditedFor(clip.aspectRatio)));
  const note =
    job && job.state !== 'failed' ? 'Making the clip…' : elsewhere ? 'In another browser' : null;

  return (
    <li>
      <button
        type="button"
        autoFocus={focused}
        className="group flex w-full cursor-pointer flex-col gap-2 rounded-xl text-left"
        onClick={onOpen}
      >
        <span className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-xl bg-muted">
          {poster ? (
            // eslint-disable-next-line @next/next/no-img-element -- a frame held in memory, which the image optimiser can't see
            <img src={poster} alt="" className="size-full object-contain" />
          ) : (
            <Clock aria-hidden strokeWidth={1.5} className="size-8 text-muted-foreground" />
          )}
          <span
            aria-hidden
            className="absolute inset-0 bg-black opacity-0 transition-opacity group-hover:opacity-25 group-focus-visible:opacity-25 motion-reduce:transition-none"
          />
          {length && (
            <span className="absolute right-2 bottom-2 rounded-md bg-black/75 px-1.5 py-0.5 text-xs text-white tabular-nums">
              <span className="sr-only">Clip length </span>
              {length}
            </span>
          )}
        </span>
        <span className="flex min-w-0 flex-col px-1">
          <span className="truncate text-sm font-medium">{session.title}</span>
          <span className="text-xs text-muted-foreground">
            {dayFormat.format(dateOf(session))} · {formatDuration(focusedMs(session))}
          </span>
          {note && <span className="text-xs text-muted-foreground">{note}</span>}
        </span>
      </button>
    </li>
  );
}
