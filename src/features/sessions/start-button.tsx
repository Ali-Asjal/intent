'use client';

import { Play } from 'lucide-react';
import { useState, type ComponentProps } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import type { StartSession } from '@/contracts/sessions';
import { useSessionLength } from '../settings/preferences';
import { useTodaySessions } from './api';
import { useStartSession } from './session-provider';
import { StartModeButtons } from './start-mode';

type StartButtonProps = Omit<ComponentProps<typeof Button>, 'onClick' | 'disabled'> & {
  /** What the session is on. */
  sessionOn: Omit<StartSession, 'id'>;
  onStarted?: () => void;
};

/** Starts a session on a block or goal, asking first whether to record. Only one can run. */
export function StartButton({ sessionOn, onStarted, children, ...props }: StartButtonProps) {
  const start = useStartSession();
  const { data, live } = useTodaySessions();
  const [length] = useSessionLength();
  // Kept until the start succeeds, so pressing again after a lost reply starts nothing new.
  const [id, setId] = useState(() => crypto.randomUUID());
  const [asking, setAsking] = useState(false);

  return (
    <>
      <Button
        {...props}
        disabled={!data || live !== null || start.isPending}
        title={live ? 'Finish the running session first.' : props.title}
        onClick={() => {
          setAsking(true);
        }}
      >
        <Play aria-hidden />
        {children}
      </Button>
      <Dialog open={asking} onOpenChange={setAsking} title="How do you want to run it?">
        <div className="flex flex-col gap-3">
          {start.error && (
            <p role="alert" className="text-sm">
              {start.error.message}
            </p>
          )}
          <StartModeButtons
            disabled={start.isPending}
            onChoose={(record) => {
              start.mutate(
                { plannedMinutes: length || null, ...sessionOn, id, record },
                {
                  onSuccess: () => {
                    setId(crypto.randomUUID());
                    setAsking(false);
                    onStarted?.();
                  },
                },
              );
            }}
          />
        </div>
      </Dialog>
    </>
  );
}
