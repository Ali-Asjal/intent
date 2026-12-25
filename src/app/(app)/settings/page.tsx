import type { Metadata } from 'next';
import { linkProblem } from '@/features/auth/problems';
import { SettingsScreen } from '@/features/settings/settings-screen';

export const metadata: Metadata = { title: 'Settings · Intent' };

type SettingsPageProps = {
  /** Why Google or GitHub sent someone back without connecting their account. */
  searchParams: Promise<{ error?: string | string[] }>;
};

export default async function SettingsPage({ searchParams }: Readonly<SettingsPageProps>) {
  const { error } = await searchParams;
  return <SettingsScreen returned={linkProblem(Array.isArray(error) ? error[0] : error)} />;
}
