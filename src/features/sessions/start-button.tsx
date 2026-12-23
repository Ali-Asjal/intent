'use client';

import { Play } from 'lucide-react';
import { useState, type ComponentProps } from 'react';
import { Button } from '@/components/ui/button';
import type { StartSession } from '@/contracts/sessions';
import { useSessionLength } from '../settings/preferences';
import { useTodaySessions } from './api';
import { useStartSession } from './session-provider';

type StartButtonProps = Omit<ComponentProps<typeof Button>, 'onClick' | 'disabled'> & {
  /** What the session is on. */
  sessionOn: Omit<StartSession, 'id'>;
  onStarted?: () => void;
};

/** Starts a session on a block or goal. Only one can run at a time. */
export function StartButton({ sessionOn, onStarted, children, ...props }: StartButtonProps) {
  const start = useStartSession();
  const { data, live } = useTodaySessions();
  const [length] = useSessionLength();
  // Kept until the start succeeds, so pressing again after a lost reply starts nothing new.
  const [id, setId] = useState(() => crypto.randomUUID());

  return (
    <>
      <Button
        {...props}
        disabled={!data || live !== null || start.isPending}
        title={live ? 'Finish the running session first.' : props.title}
        onClick={() => {
          start.mutate(
            { plannedMinutes: Number(length) || null, ...sessionOn, id },
            {
              onSuccess: () => {
                setId(crypto.randomUUID());
                onStarted?.();
              },
            },
          );
        }}
      >
        <Play aria-hidden />
        {children}
      </Button>
      {start.error && (
        <p role="alert" className="text-sm">
          {start.error.message}
        </p>
      )}
    </>
  );
}
