import type { ReactNode } from "react";

/** Title block at the top of a page. `children`: the page's main action, at the end of the row on wide screens. */
export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
      <div className="min-w-0 space-y-1.5">
        <h1 className="text-heading lg:text-display">{title}</h1>
        {subtitle && <p className="max-w-2xl text-muted lg:text-lg">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}
