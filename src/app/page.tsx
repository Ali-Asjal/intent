import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-start justify-center gap-4 p-8">
      <h1 className="text-3xl font-semibold">Intent</h1>
      <p className="text-muted-foreground">
        Plan your time, move goals forward and record focus sessions.
      </p>
      <Button asChild>
        <Link href="/today">Open today</Link>
      </Button>
    </main>
  );
}
