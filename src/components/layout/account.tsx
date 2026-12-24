'use client';

import { Settings } from 'lucide-react';
import Link from 'next/link';
import { createContext, useContext } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/cn';
import { Tooltip } from '@/components/ui/tooltip';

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

/** Who is signed in, with settings and sign-out, at the foot of the sidebar. */
export function AccountSection({ onSettings }: Readonly<{ onSettings: boolean }>) {
  const { name, isGuest, signOut } = useAccount();

  return (
    <div
      // Always in reach, however long the sidebar is.
      className="sticky bottom-0 mt-auto flex items-center gap-1 border-t bg-background pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
    >
      <p className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
        {isGuest ? 'Guest' : name}
      </p>
      <Tooltip label="Settings" side="top">
        <Button
          asChild
          variant="ghost"
          size="icon"
          className={cn('size-8 text-muted-foreground', onSettings && 'bg-muted text-highlight')}
        >
          <Link
            href="/settings"
            aria-label="Settings"
            aria-current={onSettings ? 'page' : undefined}
          >
            <Settings aria-hidden />
          </Link>
        </Button>
      </Tooltip>
      <Button variant="ghost" size="sm" onClick={signOut}>
        Sign out
      </Button>
    </div>
  );
}
