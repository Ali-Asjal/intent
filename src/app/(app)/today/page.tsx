import type { Metadata } from 'next';
import { ScheduleScreen } from '@/features/schedule/schedule-screen';

export const metadata: Metadata = { title: 'Today · Intent' };

export default function TodayPage() {
  return <ScheduleScreen />;
}
