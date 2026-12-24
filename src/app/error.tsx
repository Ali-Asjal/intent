'use client';

import { Button } from '@/components/ui/button';
import { MessagePage } from '@/components/ui/message-page';

/** Shown when a page breaks. The error is not logged, because it could quote what was typed. */
export default function ErrorPage({ retry }: Readonly<{ error: unknown; retry: () => void }>) {
  return (
    <MessagePage
      title="Something went wrong"
      message="Your saved plans and sessions are safe. Trying again usually helps."
    >
      <Button onClick={retry}>Try again</Button>
      <Button asChild variant="outline">
        {/* A full load, in case what broke is still in memory. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- see above */}
        <a href="/">Go to the start</a>
      </Button>
    </MessagePage>
  );
}
