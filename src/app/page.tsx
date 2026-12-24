import { headers } from 'next/headers';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/ui/logo';
import { SignInOptions } from '@/features/auth/sign-in-options';
import { currentUser } from '@/server/auth/session';
import { githubCredentials } from '@/server/env';

export default async function HomePage() {
  const user = await currentUser(await headers());

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-start justify-center gap-4 p-8">
      {/* The name is in the heading below. */}
      <span aria-hidden>
        <Logo className="size-24 drop-shadow-[0_0_14px_rgb(255_200_5/0.35)]" />
      </span>
      <h1 className="text-6xl font-semibold">Intent</h1>
      <p className="text-lg text-muted-foreground">
        Plan your time, move goals forward and record focus sessions.
      </p>
      {user ? (
        <Button asChild>
          <Link href="/today">Open today</Link>
        </Button>
      ) : (
        <SignInOptions github={githubCredentials() !== null} />
      )}
    </main>
  );
}
