/**
 * Plays a clip with its edits drawn on top, so that a change shows at once and nothing has to be
 * made first. A hidden video element decodes the clip, and each of its frames is drawn to a canvas.
 */
import type { Edit } from '@/domain/timelapse/edit';
import { cropRect, videoFps, videoSize } from '@/domain/timelapse/timelapse';
import { drawExtras } from './draw';
import { loadPageFonts } from './fonts';
import type { Extras } from './renderer';

export type PlayerState = {
  ready: boolean;
  playing: boolean;
  /** Where it is, as a share of the whole clip from 0 to 1. */
  position: number;
};

export function createPlayer() {
  let state: PlayerState = { ready: false, playing: false, position: 0 };
  let video: HTMLVideoElement | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let shown: { edit: Edit; extras: Extras } | null = null;
  let tick = 0;
  const listeners = new Set<() => void>();

  function set(changes: Partial<PlayerState>) {
    state = { ...state, ...changes };
    for (const listener of listeners) listener();
  }

  const frames = () => shown?.extras.moments.length ?? 1;
  /** The clip's length in seconds. The element's own can differ by a rounding. */
  const seconds = () => frames() / videoFps;
  const first = () => (shown?.edit.trim.start ?? 0) * seconds();
  /** The last frame that is kept, not the moment after it. */
  const last = () => Math.max(first(), (shown?.edit.trim.end ?? 1) * seconds() - 1 / videoFps);

  function draw() {
    if (!video || !canvas || !shown || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA)
      return;
    const { edit, extras } = shown;
    const { videoWidth, videoHeight } = video;
    const { width, height } = videoSize(edit.aspectRatio, videoWidth, videoHeight);
    // Setting a size clears the canvas, even when it is the same.
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) return;
    const crop = cropRect(videoWidth, videoHeight, width, height, edit.focus);
    context.drawImage(video, crop.x, crop.y, crop.width, crop.height, 0, 0, width, height);
    const frame = Math.min(frames() - 1, Math.floor(video.currentTime * videoFps + 0.01));
    drawExtras(context, width, height, edit, extras, frame);
  }

  function seek(position: number) {
    if (!video) return;
    const to = Math.min(last(), Math.max(first(), position * seconds()));
    video.currentTime = to;
    set({ position: to / seconds() });
  }

  function start() {
    if (!video) return;
    if (video.ended || video.currentTime >= last()) video.currentTime = first();
    // Refused if the element goes away first, which is no problem.
    video.play().catch(() => null);
  }

  function follow() {
    tick = 0;
    if (!video || video.paused) return;
    if (!video.seeking) {
      if (video.currentTime > last() + 0.5 / videoFps) video.currentTime = first();
      else {
        draw();
        set({ position: Math.min(1, video.currentTime / seconds()) });
      }
    }
    tick = requestAnimationFrame(follow);
  }

  return {
    getState: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Uses these elements until the returned function is called. */
    mount(nextVideo: HTMLVideoElement, nextCanvas: HTMLCanvasElement) {
      video = nextVideo;
      canvas = nextCanvas;
      const stop = new AbortController();
      const on = (name: string, listener: () => void) => {
        nextVideo.addEventListener(name, listener, { signal: stop.signal });
      };
      const loaded = () => {
        set({ ready: true });
        if (shown) nextVideo.playbackRate = shown.edit.speed;
        seek(state.position);
        draw();
      };
      on('loadeddata', loaded);
      on('seeked', draw);
      on('ended', start);
      on('play', () => {
        set({ playing: true });
        cancelAnimationFrame(tick);
        follow();
      });
      on('pause', () => {
        set({ playing: false });
      });
      if (nextVideo.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) loaded();
      // Draws again once a sticker can be in its own font.
      void loadPageFonts().then(draw);
      return () => {
        stop.abort();
        cancelAnimationFrame(tick);
        nextVideo.pause();
        video = null;
        canvas = null;
        set({ ready: false, playing: false });
      };
    },
    /** Shows these edits from now on, playing or not. */
    show(edit: Edit, extras: Extras) {
      shown = { edit, extras };
      if (!video) return;
      video.playbackRate = edit.speed;
      if (video.currentTime < first() || video.currentTime > last()) {
        seek(video.currentTime / seconds());
      }
      draw();
    },
    seek,
    play: start,
    pause() {
      video?.pause();
    },
  };
}

export type Player = ReturnType<typeof createPlayer>;
