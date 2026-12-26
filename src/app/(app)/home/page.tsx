import type { Metadata } from 'next';
import { HomeScreen } from '@/features/home/home-screen';

export const metadata: Metadata = { title: 'Home · Intent' };

export default function HomePage() {
  return <HomeScreen />;
}
