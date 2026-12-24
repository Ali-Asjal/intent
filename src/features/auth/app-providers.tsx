'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useRef, useState, type ReactNode } from 'react';
import { AccountContext } from '@/components/layout/account';
import { ToastProvider } from '@/components/ui/toast';
import { ChangesProvider } from '../schedule/changes';
import { SessionProvider } from '../sessions/session-provider';
import { authClient } from './client';

type AppProvidersProps = {
  user: { id: string; name: string; isGuest: boolean };
  children: ReactNode;
};

/** Forgets the deleted account's choices and unsent changes. */
async function forget() {
  for (const storage of [window.localStorage, window.sessionStorage]) {
    for (const key of Object.keys(storage)) if (key.startsWith('intent:')) storage.removeItem(key);
  }
  // The server has already ended the session, so this only clears the cookie.
  await signOut();
}

async function signOut() {
  await authClient.signOut();
  // A full load, so that nothing cached for this account stays in memory.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load drops cached account data
  window.location.assign('/');
}

export function AppProviders({ user, children }: AppProvidersProps) {
  const [queryClient] = useState(() => new QueryClient());
  const flush = useRef<(() => Promise<void>) | null>(null);

  // A removal that could still be undone is sent first, while there is an account to send it for.
  const leave = async () => {
    await flush.current?.();
    await signOut();
  };

  return (
    <QueryClientProvider client={queryClient}>
      <AccountContext value={{ ...user, signOut: () => void leave(), leave: forget }}>
        <ToastProvider>
          <ChangesProvider flushRef={flush}>
            <SessionProvider>{children}</SessionProvider>
          </ChangesProvider>
        </ToastProvider>
      </AccountContext>
    </QueryClientProvider>
  );
}
