import { useSyncExternalStore } from 'react';

function subscribe(changed: () => void) {
  window.addEventListener('hashchange', changed);
  return () => {
    window.removeEventListener('hashchange', changed);
  };
}

const read = () => new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '';

/**
 * The token of the link that opened this page, or empty without one. It comes after the `#`, which
 * the server never sees, so there is nothing to say until the page runs in the browser.
 */
export function useLinkToken(): string | undefined {
  return useSyncExternalStore(subscribe, read, () => undefined);
}
