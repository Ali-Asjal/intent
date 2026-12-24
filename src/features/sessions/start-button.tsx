'use client';

import { Play } from 'lucide-react';
import { useState, type ComponentProps } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Tooltip } from '@/components/ui/tooltip';
import type { StartSession } from '@/contracts/sessions';
import { useSessionLength } from '../settings/preferences';
import { useTodaySessions } from './api';
import { useStartSession } from './session-provider';
import { StartModeButtons } from './start-mode';
import { TimerPicker, useTimerChoice } from './timer-picker';

type StartButtonProps = Omit<ComponentProps<typeof Button>, 'onClick' | 'disabled'> & {
  /** What the session is on. */
  sessionOn: Omit<StartSession, 'id'>;
  onStarted?: () => void;
  /** Names one that shows only its icon. */
  tooltip?: string;
};

/** Starts a session on a block or goal, asking first whether to record. Only one can run. */
export function StartButton({
  sessionOn,
  onStarted,
  tooltip,
  children,
  ...props
}: StartButtonProps) {
  const start = useStartSession();
  const { data, live } = useTodaySessions();
  const [length] = useSessionLength();
  // Kept until the start succeeds, so pressing again after a lost reply starts nothing new.
  const [id, setId] = useState(() => crypto.randomUUID());
  const [asking, setAsking] = useState(false);
  const timer = useTimerChoice(sessionOn.plannedMinutes ?? length);

  const button = (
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
  );

  return (
    <>
      {tooltip ? <Tooltip label={tooltip}>{button}</Tooltip> : button}
      <Dialog open={asking} onOpenChange={setAsking} title="How do you want to run it?">
        <div className="flex flex-col gap-4">
          <TimerPicker choice={timer} stopwatchLength={false} />
          {start.error && (
            <p role="alert" className="text-sm">
              {start.error.message}
            </p>
          )}
          <StartModeButtons
            disabled={start.isPending}
            onChoose={(record) => {
              start.mutate(
                {
                  ...timer.request,
                  ...sessionOn,
                  // A countdown is as long as was just chosen, not as the block.
                  ...(timer.mode === 'COUNTDOWN' && {
                    plannedMinutes: timer.request.plannedMinutes,
                  }),
                  id,
                  record,
                },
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
