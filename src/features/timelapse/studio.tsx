'use client';

import { ArrowLeft, Clock, Download, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { Canvas } from '@/components/layout/canvas';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import type { Session } from '@/contracts/sessions';
import { formatDuration } from '@/domain/sessions/time';
import { editedMs, isEdited, uneditedFor, type Edit } from '@/domain/timelapse/edit';
import { fileName } from '@/domain/timelapse/timelapse';
import { createPlayer } from '@/media/render/player';
import { RenderError, type RenderProblem } from '@/media/render/renderer';
import { webRenderer } from '@/media/render/web-renderer';
import type { Capture, Render } from '@/media/storage/frame-store';
import { DeleteButton, ErrorMessage } from '../goals/controls';
import { formatStart } from '../sessions/format';
import { useTimeFormat } from '../settings/use-clock';
import { useCleanUp, useFrameBytes, useObjectUrl, useSaveEdit } from './api';
import { useClips, type SessionFootage } from './clips';
import { EditorTabs } from './editor-tabs';
import { formatBytes, formatClip } from './format';
import { JobStatus, problems } from './job-status';
import { Preview } from './preview';
import { fewestFrames } from './render-queue';
import { dateOf, extrasOf, focusedMs, momentsOf } from './text';
import { useRenderJob, useRenderQueue } from './timelapse-provider';

type StudioProps = {
  /** `null` once it is known that there is no such session. */
  session: Session | null;
  loading: boolean;
  backLabel: string;
  onClose: () => void;
};

/** One session's clip and everything that can be done with it, over the whole page. */
export function Studio({ session, loading, backLabel, onClose }: Readonly<StudioProps>) {
  const clips = useClips();
  const footage = session && clips.of(session.id);

  return (
    <AppShell
      workspace="sessions"
      toolbar={
        <>
          <Button
            variant="ghost"
            size="icon"
            autoFocus
            aria-label={backLabel}
            title={backLabel}
            onClick={onClose}
          >
            <ArrowLeft aria-hidden />
          </Button>
          <h1 className="min-w-0 flex-1 truncate text-base font-semibold">
            {session?.title ?? 'Timelapse'}
          </h1>
        </>
      }
    >
      <Canvas className="px-3 pt-3 lg:px-5 lg:pt-5">
        {loading || clips.isPending ? (
          <Message>
            <span role="status">Loading the timelapse…</span>
          </Message>
        ) : !session || !footage ? (
          <Message>This session isn’t here any more.</Message>
        ) : (
          <SessionStudio session={session} footage={footage} />
        )}
        <ErrorMessage error={clips.error} />
      </Canvas>
    </AppShell>
  );
}

function Message({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="m-auto flex max-w-sm flex-col items-center gap-3 py-16 text-center text-sm text-muted-foreground">
      {children}
    </div>
  );
}

function SessionStudio({
  session,
  footage: { clip, capture, elsewhere },
}: Readonly<{ session: Session; footage: SessionFootage }>) {
  const queue = useRenderQueue();
  const job = useRenderJob(session.id);
  const { clock } = useTimeFormat();
  const canMake = (capture?.frameCount ?? 0) >= fewestFrames;
  // Closed before its clip was finished, or the clip is from before clips could be edited.
  const unmade = canMake && !clip?.times;
  // From before clips kept the shape they were recorded in, so it may have to be made again.
  const unchecked = canMake && clip !== null && !clip.asRecorded;

  useEffect(() => {
    if (unmade || unchecked) queue.make(session.id);
  }, [queue, session.id, unmade, unchecked]);

  if (clip && capture && !(unchecked && job?.state === 'rendering')) {
    return <Editor key={clip.id} session={session} clip={clip} capture={capture} />;
  }
  return (
    <Message>
      <Clock aria-hidden strokeWidth={1.25} className="size-14" />
      <p className="text-4xl font-semibold tracking-[-0.03em] text-foreground">
        {formatDuration(focusedMs(session))}
      </p>
      <p>{formatStart(session, clock)}</p>
      <div className="w-72 max-w-full text-left">
        <JobStatus sessionId={session.id} />
      </div>
      {canMake ? (
        (!job || job.state === 'failed') && (
          <Button
            variant="outline"
            onClick={() => {
              queue.make(session.id);
            }}
          >
            Make the clip
          </Button>
        )
      ) : (
        <p>
          {elsewhere
            ? 'This session’s clip is in another browser. Footage is never uploaded, so it can only be watched there.'
            : 'This session has no timelapse. Start one with recording to get a clip of it.'}
        </p>
      )}
    </Message>
  );
}

type EditorProps = { session: Session; clip: Render; capture: Capture };

function Editor({ session, clip: latest, capture }: Readonly<EditorProps>) {
  // Reading storage again gives a new copy of the same clip, which would restart the player.
  const [clip] = useState(latest);
  const url = useObjectUrl(clip.video);
  const [player] = useState(createPlayer);
  const save = useSaveEdit(session.id);
  const [edit, setEdit] = useState<Edit>(capture.edit ?? uneditedFor(clip.aspectRatio));
  const { clock } = useTimeFormat();
  const moments = useMemo(() => momentsOf(session, clip), [session, clip]);
  const extras = useMemo(
    () => extrasOf(session, moments, edit.tag, clock),
    [session, moments, edit.tag, clock],
  );
  const edited = isEdited(edit, clip.aspectRatio);

  // A later change must see this one, even before the page has drawn it again.
  const current = useRef(edit);
  function change(changes: Partial<Edit>) {
    current.current = { ...current.current, ...changes };
    player.show(current.current, extras);
    setEdit(current.current);
    save(current.current);
  }

  useEffect(() => {
    player.show(edit, extras);
  }, [player, edit, extras]);

  return (
    <div className="grid gap-5 md:landscape:grid-cols-[minmax(0,1fr)_21rem] md:landscape:items-start lg:grid-cols-[minmax(0,1fr)_27rem] lg:items-start">
      {url ? (
        <Preview
          player={player}
          url={url}
          title={session.title}
          trim={edit.trim}
          speed={edit.speed}
          clipMs={clip.durationMs}
          recordedIn={clip.aspectRatio}
        />
      ) : (
        <div />
      )}
      <div className="flex min-w-0 flex-col gap-4">
        {url && (
          <EditorTabs
            edit={edit}
            extras={extras}
            player={player}
            url={url}
            recordedIn={clip.aspectRatio}
            onChange={change}
          />
        )}
        <Actions
          clip={clip}
          name={fileName(dateOf(session), edit.aspectRatio, clip.mimeType)}
          exportVideo={
            edited
              ? (options) => webRenderer.exportVideo({ clip: clip.video, edit, extras }, options)
              : null
          }
          onRevert={() => {
            change(uneditedFor(clip.aspectRatio));
          }}
        />
        <Details
          session={session}
          clip={clip}
          capture={capture}
          lengthMs={editedMs(moments.length, edit)}
        />
      </div>
    </div>
  );
}

function saveFile(file: Blob, name: string) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // The browser reads the address after this returns.
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 60_000);
}

type ActionsProps = {
  clip: Render;
  name: string;
  /** Makes the edited file, or `null` while there is nothing to add to the clip. */
  exportVideo:
    ((options: Parameters<typeof webRenderer.exportVideo>[1]) => Promise<{ video: Blob }>) | null;
  onRevert: () => void;
};

function Actions({ clip, name, exportVideo, onRevert }: Readonly<ActionsProps>) {
  const [progress, setProgress] = useState<number | null>(null);
  const [problem, setProblem] = useState<RenderProblem | null>(null);
  const running = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      running.current?.abort();
    },
    [],
  );

  async function download() {
    setProblem(null);
    if (!exportVideo) {
      saveFile(clip.video, name);
      return;
    }
    const controller = new AbortController();
    running.current = controller;
    setProgress(0);
    try {
      const { video } = await exportVideo({ signal: controller.signal, onProgress: setProgress });
      saveFile(video, name);
    } catch (error) {
      if (!controller.signal.aborted) {
        setProblem(error instanceof RenderError ? error.problem : 'failed');
      }
    }
    setProgress(null);
  }

  const percent = Math.round((progress ?? 0) * 100);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <Button
          variant="outline"
          className="flex-1"
          disabled={!exportVideo || progress !== null}
          onClick={onRevert}
        >
          <RotateCcw aria-hidden />
          Revert
        </Button>
        {progress === null ? (
          <Button className="flex-1" onClick={() => void download()}>
            <Download aria-hidden />
            Download
          </Button>
        ) : (
          <Button
            variant="outline"
            className="flex-1"
            onClick={() => {
              running.current?.abort();
            }}
          >
            Cancel
          </Button>
        )}
      </div>
      {progress !== null && (
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <span role="status">Preparing the download…</span>
          <Progress
            value={percent}
            max={100}
            aria-label="Download progress"
            className="min-w-0 flex-1"
          />
          <span aria-hidden className="tabular-nums">
            {percent}%
          </span>
        </div>
      )}
      {problem && (
        <p role="alert" className="text-sm">
          {problems[problem]}
        </p>
      )}
    </div>
  );
}

function Details({
  session,
  clip,
  capture,
  lengthMs,
}: Readonly<EditorProps & { lengthMs: number }>) {
  const { clock } = useTimeFormat();
  const cleanUp = useCleanUp();
  const { frameCount } = capture;
  const bytes = useFrameBytes(frameCount > 0 ? capture : null);
  const facts = [
    { name: 'Recorded', value: formatStart(session, clock) },
    { name: 'Focused', value: formatDuration(focusedMs(session)) },
    {
      name: 'Clip',
      value: `${formatClip(lengthMs)} · ${String(clip.height)}p · ${formatBytes(clip.video.size)}`,
    },
    {
      name: 'Raw frames',
      value:
        frameCount === 0
          ? 'Deleted'
          : `${frameCount.toLocaleString('en-GB')}${
              bytes.data === undefined ? '' : ` · ${formatBytes(bytes.data)}`
            }`,
    },
  ];

  return (
    <section aria-label="Details" className="flex flex-col gap-3 border-t pt-4 text-sm">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        {facts.map(({ name, value }) => (
          <div key={name} className="contents">
            <dt className="text-muted-foreground">{name}</dt>
            <dd className="text-right tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="-mx-3 flex flex-wrap justify-between gap-2">
        {frameCount > 0 && (
          <DeleteButton
            name="raw frames"
            label="Delete raw frames"
            question="Delete the raw frames to free space? The clip stays and can still be edited."
            onDelete={() => {
              cleanUp.mutate({ sessionId: session.id, all: false });
            }}
          />
        )}
        <DeleteButton
          name="timelapse"
          label="Delete timelapse"
          question="Delete the clip and its raw frames? This can’t be undone. The session stays in your history."
          onDelete={() => {
            cleanUp.mutate({ sessionId: session.id, all: true });
          }}
        />
      </div>
      <ErrorMessage error={cleanUp.error} />
    </section>
  );
}
