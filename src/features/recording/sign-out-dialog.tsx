'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';

type SignOutDialogProps = {
  open: boolean;
  isGuest: boolean;
  onClose: () => void;
  /** Deletes this account's footage from the browser. */
  onDelete: () => Promise<void>;
  onSignOut: () => Promise<void>;
};

/** Asks what to do with footage that would be left behind in this browser. */
export function SignOutDialog({
  open,
  isGuest,
  onClose,
  onDelete,
  onSignOut,
}: Readonly<SignOutDialogProps>) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function leave(remove: boolean) {
    setBusy(true);
    setFailed(false);
    try {
      if (remove) await onDelete();
      await onSignOut();
    } catch {
      setBusy(false);
      setFailed(true);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title="Delete recordings from this browser?"
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm">
          This browser holds footage from your sessions. Deleting it can’t be undone.
          {isGuest && ' You can’t sign in to this guest account again to use it later.'}
        </p>
        {failed && (
          <p role="alert" className="text-sm">
            That didn’t work. Try again.
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button autoFocus variant="outline" disabled={busy} onClick={() => void leave(false)}>
            Keep and sign out
          </Button>
          <Button disabled={busy} onClick={() => void leave(true)}>
            Delete and sign out
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
