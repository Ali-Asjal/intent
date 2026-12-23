'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { AccountContext } from '@/components/layout/account';
import { SessionProvider } from '../sessions/session-provider';
import { authClient } from './client';

type AppProvidersProps = {
  user: { id: string; name: string; isGuest: boolean };
  children: ReactNode;
};

async function signOut() {
  await authClient.signOut();
  // A full load, so that nothing cached for this account stays in memory.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load drops cached account data
  window.location.assign('/');
}

export function AppProviders({ user, children }: AppProvidersProps) {
  const [queryClient] = useState(() => new QueryClient());

  return (
    <QueryClientProvider client={queryClient}>
      <AccountContext value={{ ...user, signOut: () => void signOut() }}>
        <SessionProvider>{children}</SessionProvider>
      </AccountContext>
    </QueryClientProvider>
  );
}
