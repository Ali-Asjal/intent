'use client';

import { createContext, useContext } from 'react';
import { Button } from '@/components/ui/button';

export type Account = {
  id: string;
  name: string;
  isGuest: boolean;
  signOut: () => void;
  /** Clears what this browser remembers and goes to the sign-in page, once the account is gone. */
  leave: () => Promise<void>;
};

export const AccountContext = createContext<Account | null>(null);

export function useAccount() {
  const account = useContext(AccountContext);
  if (!account) throw new Error('useAccount needs an AccountContext provider');
  return account;
}

export function AccountSection() {
  const { name, isGuest, signOut } = useAccount();

  return (
    <div className="mt-auto flex items-center justify-between gap-2 border-t pt-3">
      <p className="min-w-0 truncate text-sm text-muted-foreground">{isGuest ? 'Guest' : name}</p>
      <Button variant="ghost" size="sm" onClick={signOut}>
        Sign out
      </Button>
    </div>
  );
}
