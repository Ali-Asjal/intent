'use client';

import { Video, VideoOff } from 'lucide-react';
import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { StartProblem } from '@/media/capture/frame-source';
import type { Phase } from '@/media/capture/recorder';
import { useRecorder, useRecording } from './context';

const problems: Record<StartProblem, string> = {
  unsupported: 'Recording needs a current version of Chrome or Edge on a computer.',
  denied: 'Camera access is blocked. Allow it in the browser’s site settings, then try again.',
  'no-camera': 'No camera was found.',
  'camera-busy': 'The camera can’t be read. Another app may be using it.',
  'no-space': 'There isn’t enough free space in this browser to record.',
  elsewhere: 'Another tab is recording.',
  failed: 'The camera could not be turned on.',
};

const messages: Record<Phase, string> = {
  off: 'The camera is off. Footage stays in this browser and is never uploaded.',
  starting: 'Turning the camera on…',
  recording: 'Recording',
  paused: 'The camera is off while the session is paused.',
  waiting: 'The camera is off.',
  interrupted: 'Recording was interrupted.',
  disconnected: 'The camera was disconnected. The timer is still running.',
  'storage-full': 'This browser is out of space, so recording stopped. The timer is still running.',
  failed: 'Recording stopped unexpectedly. The timer is still running.',
  elsewhere: 'Another tab is recording this session.',
};

const actions: Partial<Record<Phase, string>> = {
  off: 'Record timelapse',
  starting: 'Record timelapse',
  recording: 'Turn camera off',
  waiting: 'Resume recording',
  interrupted: 'Resume recording',
  disconnected: 'Reconnect camera',
  'storage-full': 'Try recording again',
  failed: 'Try recording again',
};

/** Phases where the person may rather go on with the timer alone. */
const canGiveUp: readonly Phase[] = [
  'waiting',
  'interrupted',
  'disconnected',
  'storage-full',
  'failed',
];

type CameraPanelProps = {
  /** Ends the session when its recording stopped. */
  onRecover: (lastFrameAt: number) => void;
  recovering: boolean;
};

/** The camera in the focus view: off until asked for, and always plain to see when on. */
export function CameraPanel({ onRecover, recovering }: Readonly<CameraPanelProps>) {
  const recorder = useRecorder();
  const { phase, problem, frameCount, lastFrameAt } = useRecording();
  const action = actions[phase];

  return (
    <section aria-label="Timelapse" className="flex w-full flex-col items-center gap-2 text-sm">
      {/* Announced, but not a second status beside the timer's. */}
      <p aria-live="polite" className="flex items-center gap-2 text-muted-foreground">
        {phase === 'recording' && (
          <span aria-hidden className="size-2.5 animate-pulse rounded-full bg-alert" />
        )}
        {messages[phase]}
      </p>
      {frameCount > 0 && (
        <p className="text-muted-foreground tabular-nums">
          {frameCount} {frameCount === 1 ? 'frame' : 'frames'} saved in this browser
        </p>
      )}
      {problem && <p role="alert">{problems[problem]}</p>}
      <div className="flex flex-wrap justify-center gap-2">
        {action && (
          // One button through every phase, so that focus stays on it as the label changes.
          <Button
            variant="outline"
            size="sm"
            aria-disabled={phase === 'starting'}
            onClick={() => {
              if (phase === 'recording') void recorder.turnOff();
              else if (phase !== 'starting') void recorder.record();
            }}
          >
            {phase === 'recording' ? <VideoOff aria-hidden /> : <Video aria-hidden />}
            {action}
          </Button>
        )}
        {phase === 'interrupted' && lastFrameAt !== null && (
          <Button
            variant="outline"
            size="sm"
            disabled={recovering}
            onClick={() => {
              onRecover(lastFrameAt);
            }}
          >
            Finish at last frame
          </Button>
        )}
        {canGiveUp.includes(phase) && (
          <Button variant="ghost" size="sm" onClick={() => void recorder.turnOff()}>
            Carry on without camera
          </Button>
        )}
      </div>
    </section>
  );
}

/** What the camera sees, placed by whoever shows it. */
export function CameraPreview({ stream }: Readonly<{ stream: MediaStream }>) {
  const video = useRef<HTMLVideoElement>(null);
  // A phone's camera is upright when the phone is, and changes if it is turned.
  const [ratio, setRatio] = useState(16 / 9);
  useEffect(() => {
    if (video.current) video.current.srcObject = stream;
  }, [stream]);
  return (
    <video
      ref={video}
      autoPlay
      muted
      playsInline
      aria-label="Camera preview"
      onResize={({ currentTarget: { videoWidth, videoHeight } }) => {
        if (videoWidth > 0 && videoHeight > 0) setRatio(videoWidth / videoHeight);
      }}
      style={{ aspectRatio: ratio, '--ratio': ratio } as CSSProperties}
      // As large as its column allows without the page scrolling. On a phone, where the timer is
      // under it, an upright picture takes no more than half the height.
      className="w-[min(100%,(100dvh-7rem)*var(--ratio))] justify-self-center rounded-xl bg-black object-contain max-sm:w-[min(100%,48dvh*var(--ratio))]"
    />
  );
}
