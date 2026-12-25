import { headers } from 'next/headers';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/ui/logo';
import { signInProviders } from '@/contracts/sign-in';
import { returnProblem } from '@/features/auth/problems';
import { SignInOptions } from '@/features/auth/sign-in-options';
import { currentUser } from '@/server/auth/session';
import { mailSettings, providerCredentials } from '@/server/env';

type HomePageProps = {
  /** Why Google or GitHub sent someone back without signing them in. */
  searchParams: Promise<{ error?: string | string[] }>;
};

export default async function HomePage({ searchParams }: Readonly<HomePageProps>) {
  const user = await currentUser(await headers());
  const { error } = await searchParams;
  const available = providerCredentials();
  const withEmail = mailSettings() !== null;

  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-md content-center gap-8 p-6 lg:max-w-5xl lg:grid-cols-[1fr_24rem] lg:items-center lg:gap-16 lg:p-8">
      <div className="flex flex-col items-start gap-4">
        {/* The name is in the heading below. */}
        <span aria-hidden>
          <Logo className="size-16 lg:size-24" />
        </span>
        <h1 className="editorial text-7xl lg:text-8xl">Intent</h1>
        <p className="text-lg text-muted-foreground">
          Plan your time, move goals forward and stay accountable by recording focus sessions.
        </p>
        {user && (
          <Button asChild>
            <Link href="/today">Open today</Link>
          </Button>
        )}
        <Link
          href="/privacy"
          className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          Privacy
        </Link>
      </div>
      {!user && (
        <SignInOptions
          providers={signInProviders.filter((provider) => available[provider])}
          withEmail={withEmail}
          returned={returnProblem(Array.isArray(error) ? error[0] : error, withEmail)}
        />
      )}
    </main>
  );
}
