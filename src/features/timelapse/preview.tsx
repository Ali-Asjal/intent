'use client';

import { Pause, Play } from 'lucide-react';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import type { Trim } from '@/domain/timelapse/edit';
import type { AspectRatio } from '@/domain/timelapse/timelapse';
import type { Player, PlayerState } from '@/media/render/player';
import { formatClip } from './format';

const idle: PlayerState = { ready: false, playing: false, position: 0 };

export const usePlayerState = (player: Player) =>
  useSyncExternalStore(player.subscribe, player.getState, () => idle);

type PreviewProps = {
  player: Player;
  /** The address of the unedited clip. */
  url: string;
  title: string;
  trim: Trim;
  speed: number;
  clipMs: number;
  recordedIn: AspectRatio;
};

/** The clip as edited so far, playing in a loop. */
export function Preview({
  player,
  url,
  title,
  trim,
  speed,
  clipMs,
  recordedIn,
}: Readonly<PreviewProps>) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!video.current || !canvas.current) return;
    const unmount = player.mount(video.current, canvas.current);
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) player.play();
    return unmount;
  }, [player, url]);

  return (
    <section aria-label="Preview" className="flex min-w-0 flex-col gap-3">
      {/* A fixed height, so that changing the shape doesn't move the controls. */}
      <div
        className={cn(
          'flex h-[42dvh] items-center justify-center md:landscape:h-[calc(100dvh-12rem)] md:landscape:min-h-44 lg:h-[calc(100dvh-16rem)] lg:min-h-72',
          // An upright clip needs the height that a wide one would leave empty.
          recordedIn === '9:16' ? 'max-sm:h-[54dvh]' : 'max-sm:h-[min(42dvh,75vw)]',
        )}
      >
        <video ref={video} src={url} muted playsInline preload="auto" className="hidden" />
        <canvas
          ref={canvas}
          role="img"
          aria-label={`Timelapse of ${title}`}
          width={1920}
          height={1080}
          className="max-h-full max-w-full rounded-xl bg-black"
        />
      </div>
      <Transport player={player} trim={trim} speed={speed} clipMs={clipMs} />
    </section>
  );
}

function Transport({
  player,
  trim,
  speed,
  clipMs,
}: Readonly<Pick<PreviewProps, 'player' | 'trim' | 'speed' | 'clipMs'>>) {
  const { ready, playing, position } = usePlayerState(player);
  const kept = trim.end - trim.start;
  const done = Math.min(1, Math.max(0, (position - trim.start) / kept));
  const lengthMs = (kept * clipMs) / speed;
  const time = `${formatClip(done * lengthMs)} of ${formatClip(lengthMs)}`;

  return (
    <div className="flex items-center gap-3">
      <Button
        variant="outline"
        size="icon"
        className="rounded-full"
        aria-label={playing ? 'Pause' : 'Play'}
        disabled={!ready}
        onClick={() => {
          if (playing) player.pause();
          else player.play();
        }}
      >
        {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
      </Button>
      <input
        type="range"
        aria-label="Position"
        aria-valuetext={time}
        min={0}
        max={1000}
        step={5}
        className="min-w-0 flex-1 cursor-pointer accent-primary"
        value={Math.round(done * 1000)}
        onChange={(event) => {
          player.seek(trim.start + (Number(event.target.value) / 1000) * kept);
        }}
      />
      <span aria-hidden className="text-xs text-muted-foreground tabular-nums">
        {time}
      </span>
    </div>
  );
}
