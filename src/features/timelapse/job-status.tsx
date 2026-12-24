'use client';

import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import type { RenderProblem } from '@/media/render/renderer';
import { useRenderJob, useRenderQueue } from './timelapse-provider';

export const problems: Record<RenderProblem, string> = {
  'no-frames': 'There are no saved frames for this session.',
  unsupported: 'This browser can’t encode video. Use Chrome or Edge on a computer.',
  'storage-full': 'There isn’t room to save the video. Free some space and try again.',
  failed: 'The video couldn’t be made. Try again.',
};

/** How far a session's video has got, or why it failed. */
export function JobStatus({ sessionId }: Readonly<{ sessionId: string }>) {
  const job = useRenderJob(sessionId);
  const queue = useRenderQueue();
  if (!job) return null;
  if (job.state === 'failed') {
    return (
      <p role="alert" className="text-sm">
        {problems[job.problem]}
      </p>
    );
  }
  const percent = job.state === 'rendering' ? Math.round(job.progress * 100) : 0;
  return (
    <div className="flex items-center gap-3">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-sm">
          {job.state === 'waiting' ? 'Waiting to make the video…' : 'Making the timelapse…'}{' '}
          <span className="tabular-nums" aria-hidden>
            {percent}%
          </span>
        </p>
        <Progress value={percent} max={100} aria-label="Video progress" />
      </div>
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          queue.cancel(sessionId);
        }}
      >
        Cancel
      </Button>
    </div>
  );
}
