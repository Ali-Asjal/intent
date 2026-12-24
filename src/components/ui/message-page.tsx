import type { ReactNode } from 'react';
import { Logo } from './logo';

/** A page with one thing to say, such as that something is missing. */
export function MessagePage({
  title,
  message,
  children,
}: Readonly<{ title: string; message: string; children: ReactNode }>) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-start justify-center gap-4 p-8">
      <Logo className="size-14" line={16} />
      <h1 className="text-4xl font-semibold">{title}</h1>
      <p className="text-lg text-muted-foreground">{message}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </main>
  );
}
