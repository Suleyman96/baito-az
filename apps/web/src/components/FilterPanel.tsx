import { SlidersHorizontal } from "lucide-react";
import type { ReactNode } from "react";
import type { Dictionary } from "@/i18n/dictionaries";
import { t } from "@/lib/format";

/** Selects and inputs inside the panel */
export const filterFieldClass =
  "min-h-13 w-full min-w-0 rounded-control border border-transparent bg-token-surface-muted px-3.5 py-2.5 text-base transition placeholder:text-token-text-placeholder focus-visible:outline-2 focus-visible:outline-accent";

/**
 * The filter button beside a search field and the panel it opens under that row. Place it in the search's
 * `relative` form, which leaves room on the right for the button. `count`: how many filters are on.
 */
export function FilterPanel({ dict, count, children }: { dict: Dictionary; count: number; children: ReactNode }) {
  return (
    <details>
      <summary
        aria-label={count ? t(dict.home.filtersActive, { count }) : dict.home.filters}
        title={dict.home.filters}
        className="absolute right-0 top-0 flex size-14.5 cursor-pointer list-none items-center justify-center gap-2.5 rounded-control bg-token-action-strong font-bold text-token-on-action-strong transition hover:bg-token-action-strong/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent lg:h-16 lg:w-38 lg:rounded-card [&::-webkit-details-marker]:hidden"
      >
        <SlidersHorizontal className="size-5.5" aria-hidden />
        <span className="hidden lg:inline">{dict.home.filters}</span>
        {count > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex size-6 items-center justify-center rounded-full border-2 border-background bg-brand text-caption font-bold text-on-brand">
            {count}
          </span>
        )}
      </summary>
      <div className="mt-3 grid gap-2.5 rounded-card border border-line bg-surface p-3 sm:grid-cols-2 sm:p-4 lg:grid-cols-3">
        {children}
      </div>
    </details>
  );
}
