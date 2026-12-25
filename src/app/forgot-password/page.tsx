import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AccountPage } from '@/features/auth/account-page';
import { ForgotPassword } from '@/features/auth/forgot-password';
import { mailSettings } from '@/server/env';

export const metadata: Metadata = { title: 'Forgot password · Intent' };

export default function ForgotPasswordPage() {
  if (!mailSettings()) notFound();
  return (
    <AccountPage
      title="Forgot password"
      intro="Enter your address to get a link for choosing a new one."
    >
      <ForgotPassword />
    </AccountPage>
  );
}
