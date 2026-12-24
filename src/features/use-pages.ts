'use client';

import { useState } from 'react';

/**
 * Shows a long list some at a time. `reach` is an item that must be among them from the start,
 * such as the one just returned from, or -1.
 */
export function usePages(total: number, size: number, reach: number) {
  const [count, setCount] = useState(() => Math.max(1, Math.ceil((reach + 1) / size)) * size);
  return {
    count,
    left: Math.max(0, total - count),
    more: () => {
      setCount(count + size);
    },
  };
}
