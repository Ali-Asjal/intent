import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AccountPage } from '@/features/auth/account-page';
import { ResetPassword } from '@/features/auth/reset-password';
import { mailSettings } from '@/server/env';

export const metadata: Metadata = { title: 'New password · Intent' };

export default function ResetPasswordPage() {
  if (!mailSettings()) notFound();
  return (
    <AccountPage title="New password">
      <ResetPassword />
    </AccountPage>
  );
}
