'use client';

import Link from 'next/link';
import { useEffect, useRef, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { spentLink } from './problems';

/** What came of a link from a message. Takes focus, because it replaces the button that had it. */
export function Done({
  title,
  children,
  href = '/',
  action = 'Sign in',
}: Readonly<{ title: string; children: ReactNode; href?: string; action?: string }>) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  return (
    <div className="flex flex-col items-start gap-3">
      <h2 ref={heading} tabIndex={-1} className="text-xl font-semibold outline-none">
        {title}
      </h2>
      <p className="text-sm text-muted-foreground">{children}</p>
      <Button asChild>
        <Link href={href}>{action}</Link>
      </Button>
    </div>
  );
}

export function SpentLink({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="flex flex-col items-start gap-3">
      <p role="alert" className="text-sm text-alert">
        {spentLink}
      </p>
      {children}
    </div>
  );
}
