import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { AppProviders } from '@/features/auth/app-providers';
import { currentUser } from '@/server/auth/session';

export default async function AppLayout({ children }: Readonly<{ children: ReactNode }>) {
  // `headers` comes first: it marks the page as dynamic before anything needs a secret.
  const user = await currentUser(await headers());
  if (!user) redirect('/');

  return <AppProviders user={user}>{children}</AppProviders>;
}
