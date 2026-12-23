import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { themeCookie, toTheme } from '@/components/layout/theme';
import './globals.css';

export const metadata: Metadata = {
  title: 'Intent',
  description: 'Plan your time, move goals forward and record focus sessions.',
};

// `cover` lets the page use the whole of a phone screen, keeping clear of notches itself.
export const viewport: Viewport = { viewportFit: 'cover' };

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const theme = toTheme((await cookies()).get(themeCookie)?.value);

  return (
    <html lang="en" data-theme={theme === 'system' ? undefined : theme}>
      <body>{children}</body>
    </html>
  );
}
