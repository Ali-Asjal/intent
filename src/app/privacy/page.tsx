import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/ui/logo';
import { mailSettings } from '@/server/env';

export const metadata: Metadata = {
  title: 'Privacy · Intent',
  description: 'What Intent keeps about you, where it is and how to delete it.',
};

/** Change this along with the words below. */
const updated = '25 December 2026';

/** What is kept, and for how long. */
const kept: { what: string; how: string }[] = [
  {
    what: 'Your name and email address',
    how: 'From you, Google or GitHub. Kept until you delete your account.',
  },
  {
    what: 'Your password, if you use one',
    how: 'Only as a hash, which can’t be turned back into the password. Kept until you delete your account.',
  },
  {
    what: 'Your picture and sign-in tokens, if you use Google or GitHub',
    how: 'Kept until you delete your account.',
  },
  {
    what: 'Google and GitHub accounts you connect',
    how: 'The same tokens and, from Google, that account’s email address. Kept until you remove them or delete your account.',
  },
  {
    what: 'A name, email address and password hash given to keep a guest account',
    how: 'Held until the link sent to the address is used, or for about two days at most.',
  },
  {
    what: 'Your goals, milestones, calendar and sessions',
    how: 'Kept until you delete them or your account.',
  },
  {
    what: 'Details of your timelapses, such as their length and size',
    how: 'Never the video itself. Kept until you delete the session or your account.',
  },
  {
    what: 'Where you are signed in, with the IP address and browser',
    how: 'Deleted when you sign out, or within about a day of the sign-in expiring.',
  },
  {
    what: 'IP addresses, counted to limit sign-in attempts',
    how: 'Kept for one to two days.',
  },
  {
    what: 'How many changes your account has just made, counted to limit them',
    how: 'Kept for one to two days.',
  },
];

export default function PrivacyPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col items-start gap-10 p-6 sm:p-8 lg:py-16">
      <header className="flex flex-col items-start gap-4">
        <Link href="/" aria-label="Intent, to the start">
          <Logo className="size-14" line={16} />
        </Link>
        <h1 className="editorial text-6xl">Privacy</h1>
        <p className="text-lg text-muted-foreground">
          Your recordings never leave your browser. Your account keeps only what it needs to show
          your plans on every device.
        </p>
        <p className="text-sm text-muted-foreground">Last updated {updated}</p>
      </header>

      <Section title="Your camera and recordings">
        <p>
          The camera is off until you turn it on for a session, and a red dot shows while it
          records. It goes off when you pause or finish. Intent never uses the microphone.
        </p>
        <p>
          Pictures and timelapses are made, edited and kept in your browser. They are never
          uploaded, and nobody else can see them unless you share them.
        </p>
        <p>
          Deleting a session deletes its recording. Deleting your account deletes every recording in
          the browser you do it from, and signing out asks whether to. Recordings in your other
          browsers, or from a guest account that has expired, stay until you clear those browsers’
          data for this site.
        </p>
      </Section>

      <Section title="What your account keeps">
        <dl className="flex w-full flex-col divide-y border-y">
          {kept.map(({ what, how }) => (
            <div key={what} className="flex flex-col gap-1 py-3">
              <dt className="font-medium">{what}</dt>
              <dd className="text-muted-foreground">{how}</dd>
            </div>
          ))}
        </dl>
        <p>
          Guest accounts are deleted with everything in them after a day, or two at the latest,
          unless you turn yours into an account from Settings.
        </p>
      </Section>

      <Section title="Signing in with Google or GitHub">
        <p>
          They tell Intent your name, email address and picture. Intent uses these only to sign you
          in and to show your name. It can’t see your password, and never reads your mail, files,
          contacts or code.
        </p>
      </Section>

      <Section title="Who else handles it">
        <p>
          Vercel runs the site and Neon holds the database, so your account’s data passes through
          them.
        </p>
        {mailSettings() && (
          <p>
            If you use an email address and password, Resend delivers messages to confirm the
            address or choose a new password. It gets the address and the message, which has a link
            and nothing else about your account. You get no other mail.
          </p>
        )}
        <p>
          It is not sold, used for advertising or given to anyone else. There are no analytics or
          trackers, and the pages ask nothing of other sites. When something fails, the kind of
          error and where it happened are logged, never what you typed.
        </p>
      </Section>

      <Section title="Cookies and browser storage">
        <p>
          Cookies keep you signed in, protect signing in, and remember your theme. Your browser’s
          storage holds your recordings, your display choices and changes waiting to be saved.
        </p>
      </Section>

      <Section title="Your choices">
        <p>
          In Settings you can connect or remove ways to sign in, download everything your account
          keeps, or delete the account. Deleting it happens at once and can’t be undone.
        </p>
      </Section>

      <Button asChild variant="outline">
        <Link href="/">Back to the start</Link>
      </Button>
    </main>
  );
}

function Section({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <section className="flex w-full flex-col gap-3 leading-relaxed">
      <h2 className="text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}
