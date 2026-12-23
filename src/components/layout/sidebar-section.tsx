import { useId, type ReactNode } from 'react';

export function SidebarSection({
  title,
  children,
}: Readonly<{ title: string; children: ReactNode }>) {
  const titleId = useId();

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-2">
      <h2 id={titleId} className="text-sm font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}
