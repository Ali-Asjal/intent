import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AccountPage } from '@/features/auth/account-page';
import { ConfirmEmail } from '@/features/auth/confirm-email';
import { mailSettings } from '@/server/env';

export const metadata: Metadata = { title: 'Confirm your email · Intent' };

export default function ConfirmEmailPage() {
  if (!mailSettings()) notFound();
  return (
    <AccountPage title="Confirm your email">
      <ConfirmEmail />
    </AccountPage>
  );
}
