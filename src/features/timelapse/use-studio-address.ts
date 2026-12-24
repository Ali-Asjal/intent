'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

/**
 * The open studio is in the address, so that Back closes it and a reload keeps it. `base` is
 * the page it opens over.
 */
export function useStudioAddress(base: string) {
  const open = useSearchParams().get('session');
  const [last, setLast] = useState<string | null>(null);
  const pushed = useRef(false);

  useEffect(() => {
    if (open === null) return;
    return () => {
      // It has closed, and the one it was opened from has the focus back. Kept any longer, that one
      // would take the focus again whenever a filter draws the list anew.
      setLast(null);
    };
  }, [open]);

  return {
    open,
    /** The one opened most recently, until the focus is back on it. */
    last,
    show: (sessionId: string) => {
      setLast(sessionId);
      pushed.current = true;
      window.history.pushState(null, '', `${base}?session=${sessionId}`);
    },
    close: () => {
      if (pushed.current) window.history.back();
      else window.history.replaceState(null, '', base);
      pushed.current = false;
    },
  };
}
