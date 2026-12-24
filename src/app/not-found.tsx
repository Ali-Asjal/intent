import type { Metadata } from 'next';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { MessagePage } from '@/components/ui/message-page';

export const metadata: Metadata = { title: 'Page not found · Intent' };

export default function NotFound() {
  return (
    <MessagePage title="Page not found" message="There is nothing at this address.">
      <Button asChild>
        <Link href="/">Go to the start</Link>
      </Button>
    </MessagePage>
  );
}
