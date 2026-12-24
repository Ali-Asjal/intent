'use client';

import { createContext, use, useState, type ReactNode } from 'react';
import type { Session } from '@/contracts/sessions';
import { RecordingProvider } from '../recording/recording-provider';
import { TimelapseProvider } from '../timelapse/timelapse-provider';
import { useStartMutation, useTodaySessions } from './api';
import { FocusView } from './focus-view';
import { StillWorking } from './still-working';
import { TabTimer } from './tab-timer';
import { TimerKeeper } from './timer-keeper';
import { WrapUp } from './wrap-up';

/** Where focus goes when the focus view closes. */
export const dockButtonId = 'session-dock-primary';

type FocusViewControls = { show: () => void };

const FocusViewContext = createContext<FocusViewControls | null>(null);

/** Keeps the running session's focus view above whichever workspace is open. */
export function SessionProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [minimised, setMinimised] = useState(false);
  /** The session just finished, until it has been looked over. */
  const [finished, setFinished] = useState<Session | null>(null);
  const { live, data } = useTodaySessions();
  const offset = data?.offset ?? 0;

  return (
    <TimelapseProvider>
      <RecordingProvider>
        <FocusViewContext
          value={{
            show: () => {
              setMinimised(false);
            },
          }}
        >
          {children}
          {live && <TabTimer session={live} offset={offset} />}
          {live && (
            <TimerKeeper
              key={`timer:${live.id}`}
              session={live}
              offset={offset}
              minimised={minimised}
            />
          )}
          {live && !minimised && (
            <FocusView
              key={live.id}
              session={live}
              offset={offset}
              onMinimise={() => {
                setMinimised(true);
              }}
              onFinished={setFinished}
            />
          )}
          {live && (
            <StillWorking
              key={`check:${live.id}`}
              session={live}
              offset={offset}
              onFinished={setFinished}
            />
          )}
          <WrapUp
            session={finished}
            onClose={() => {
              setFinished(null);
            }}
          />
        </FocusViewContext>
      </RecordingProvider>
    </TimelapseProvider>
  );
}

export function useFocusView() {
  const controls = use(FocusViewContext);
  if (!controls) throw new Error('useFocusView needs a SessionProvider.');
  return controls;
}

/** Starts a session and opens its focus view. */
export function useStartSession() {
  const { show } = useFocusView();
  return useStartMutation(show);
}
