import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AccountPage } from '@/features/auth/account-page';
import { ConfirmUpgrade } from '@/features/auth/confirm-upgrade';
import { mailSettings } from '@/server/env';

export const metadata: Metadata = { title: 'Keep your account · Intent' };

export default function ConfirmUpgradePage() {
  if (!mailSettings()) notFound();
  return (
    <AccountPage title="Keep your account">
      <ConfirmUpgrade />
    </AccountPage>
  );
}
