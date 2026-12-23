import type { Metadata } from 'next';
import { SessionsScreen } from '@/features/sessions/sessions-screen';

export const metadata: Metadata = { title: 'Sessions · Intent' };

export default function SessionsPage() {
  return <SessionsScreen />;
}
