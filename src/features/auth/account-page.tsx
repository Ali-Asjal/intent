import Link from 'next/link';
import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { Logo } from '@/components/ui/logo';

type AccountPageProps = { title: string; intro?: string; children: ReactNode };

/** A page with one step in getting into an account. */
export function AccountPage({ title, intro, children }: Readonly<AccountPageProps>) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 p-6">
      <div className="flex flex-col items-start gap-4">
        <Link href="/" aria-label="Intent, to the start">
          <Logo className="size-14" line={16} />
        </Link>
        <h1 className="editorial text-5xl">{title}</h1>
        {intro && <p className="text-muted-foreground">{intro}</p>}
      </div>
      <Card className="p-5">{children}</Card>
    </main>
  );
}
