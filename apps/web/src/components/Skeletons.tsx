// Grey placeholders shown while data streams in; they match the real layout so nothing jumps

const block = "animate-pulse rounded-lg bg-surface-2";

/** Bordered cards in a grid: companies, workers, categories. */
export function CardGridSkeleton({ count = 6, label }: { count?: number; label: string }) {
  return (
    <div role="status" aria-label={label}>
      <ul aria-hidden className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
        {Array.from({ length: count }, (_, i) => (
          <li key={i} className="flex items-center gap-4 rounded-card border border-line p-5">
            <span className={`${block} size-13 shrink-0`} />
            <span className="flex flex-1 flex-col gap-2">
              <span className={`${block} h-5 w-3/4`} />
              <span className={`${block} h-4 w-1/2`} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A page's heading and a few panels under it, for pages that wait for the logged-in user or one record. */
export function PanelsSkeleton({ label, heading = true }: { label: string; heading?: boolean }) {
  return (
    <div role="status" aria-label={label} className="space-y-6">
      {heading && <span className={`${block} block h-9 w-56 lg:h-11 lg:w-80`} />}
      <span className={`${block} block h-36`} />
      <span className={`${block} block h-24`} />
      <span className={`${block} block h-24`} />
    </div>
  );
}

/** The home page before it is known whose it is: a heading, the search and cards, as in both of its views. */
export function HomeSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="space-y-4">
      <span className={`${block} block h-9 w-56 lg:mb-6 lg:h-14 lg:w-96`} />
      <div className="flex flex-col gap-2.5 lg:flex-row">
        <span className={`${block} h-14.5 lg:h-16 lg:flex-1`} />
        <span className={`${block} h-12 lg:h-16 lg:w-60`} />
      </div>
      <span className={`${block} block h-28`} />
      <span className={`${block} block h-60`} />
    </div>
  );
}

/** Matches a strip of JobCards; `className` is the strip's own layout. */
export function JobCardsSkeleton({ label, className }: { label: string; className: string }) {
  return (
    <div role="status" aria-label={label}>
      <ul aria-hidden className={className}>
        {Array.from({ length: 4 }, (_, i) => (
          <li key={i} className="w-65.5 shrink-0 overflow-hidden rounded-card border border-line lg:w-auto">
            <span className="block h-24 animate-pulse bg-surface-2" />
            <span className="flex flex-col gap-2 px-3.5 pb-4 pt-3.5">
              <span className={`${block} h-5 w-3/4`} />
              <span className={`${block} h-4 w-1/2`} />
              <span className={`${block} mt-2 h-6 w-2/3`} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Matches JobList. */
export function JobRowsSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label}>
      <ul aria-hidden className="grid lg:grid-cols-2 lg:gap-x-7">
        {Array.from({ length: 8 }, (_, i) => (
          <li key={i} className="flex items-center gap-3.5 border-b border-line py-4 sm:gap-4 sm:px-3">
            <span className={`${block} h-13.5 w-12 shrink-0 sm:h-16 sm:w-15`} />
            <span className="flex flex-1 flex-col gap-2">
              <span className={`${block} h-5 w-3/5`} />
              <span className={`${block} h-4 w-4/5`} />
              <span className={`${block} h-4 w-2/5`} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Matches the search field and filter button of the jobs and workers pages. */
export function JobSearchSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="flex gap-2 lg:gap-3">
      <span className={`${block} h-14.5 flex-1 lg:h-16`} />
      <span className={`${block} size-14.5 lg:h-16 lg:w-38`} />
    </div>
  );
}
