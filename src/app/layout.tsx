import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { preload } from 'react-dom';
import { barColors, themeCookie, toTheme } from '@/components/layout/theme';
import './globals.css';

export const metadata: Metadata = {
  title: 'Intent',
  description:
    'Plan your time, move goals forward and stay accountable by recording focus sessions.',
};

const chosenTheme = async () => toTheme((await cookies()).get(themeCookie)?.value);

export async function generateViewport(): Promise<Viewport> {
  const theme = await chosenTheme();
  return {
    // Lets the page use the whole of a phone screen, keeping clear of notches itself.
    viewportFit: 'cover',
    // Windows at the bottom move up for the keyboard instead of ending up behind it.
    interactiveWidget: 'resizes-content',
    // The bar around the page, on phones that colour it.
    themeColor:
      theme === 'system'
        ? [
            { media: '(prefers-color-scheme: light)', color: barColors.light },
            { media: '(prefers-color-scheme: dark)', color: barColors.dark },
          ]
        : barColors[theme],
  };
}

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const theme = await chosenTheme();

  // Asked for with the page, so that words seldom show in another font first.
  preload('/fonts/satoshi-variable-1.woff2', { as: 'font', type: 'font/woff2', crossOrigin: '' });

  return (
    <html lang="en" data-theme={theme === 'system' ? undefined : theme}>
      <body>{children}</body>
    </html>
  );
}
