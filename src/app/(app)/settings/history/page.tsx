import type { Metadata } from 'next';
import { HistoryScreen } from '@/features/sessions/history-screen';

export const metadata: Metadata = { title: 'History · Intent' };

export default function HistoryPage() {
  return <HistoryScreen />;
}
