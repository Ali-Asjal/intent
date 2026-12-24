'use client';

import { createContext, use, useState, type ReactNode } from 'react';
import { useStartMutation, useTodaySessions } from './api';
import { FocusView } from './focus-view';
import { StillWorking } from './still-working';

/** Where focus goes when the focus view closes. */
export const dockButtonId = 'session-dock-primary';

type FocusViewControls = { show: () => void };

const FocusViewContext = createContext<FocusViewControls | null>(null);

/** Keeps the running session's focus view above whichever workspace is open. */
export function SessionProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [minimised, setMinimised] = useState(false);
  const { live, data } = useTodaySessions();

  return (
    <FocusViewContext
      value={{
        show: () => {
          setMinimised(false);
        },
      }}
    >
      {children}
      {live && !minimised && (
        <FocusView
          key={live.id}
          session={live}
          offset={data?.offset ?? 0}
          onMinimise={() => {
            setMinimised(true);
          }}
        />
      )}
      {live && <StillWorking key={`check:${live.id}`} session={live} offset={data?.offset ?? 0} />}
    </FocusViewContext>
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
