'use client';

import { Timer, Video } from 'lucide-react';
import { Button } from '@/components/ui/button';

type StartModeProps = {
  disabled: boolean;
  onChoose: (record: boolean) => void;
};

/** How a session starts. Neither is assumed, so the camera never comes on by habit. */
export function StartModeButtons({ disabled, onChoose }: Readonly<StartModeProps>) {
  return (
    <div className="flex flex-col gap-2">
      <div className="grid gap-2 sm:grid-cols-2">
        <Button
          variant="outline"
          disabled={disabled}
          onClick={() => {
            onChoose(false);
          }}
        >
          <Timer aria-hidden />
          Start timer only
        </Button>
        <Button
          disabled={disabled}
          onClick={() => {
            onChoose(true);
          }}
        >
          <Video aria-hidden />
          Start with recording
        </Button>
      </div>
      <p className="text-center text-xs text-muted-foreground">
        You can turn the camera on or off during the session.
      </p>
    </div>
  );
}
