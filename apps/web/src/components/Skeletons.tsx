// Grey placeholders shown while data streams in; they match the real layout so nothing jumps

const block = "animate-pulse rounded-lg bg-surface-2";

export function JobCardSkeleton() {
  return (
    <li aria-hidden className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-5">
      <span className={`${block} size-11 rounded-xl`} />
      <span className={`${block} h-5 w-3/4`} />
      <span className={`${block} h-4 w-1/2`} />
      <span className="mt-2 flex justify-between border-t border-dashed border-line pt-3">
        <span className={`${block} h-5 w-28`} />
        <span className={`${block} h-5 w-16 rounded-full`} />
      </span>
    </li>
  );
}

export function JobGridSkeleton({ count = 6, label }: { count?: number; label: string }) {
  return (
    <div role="status" aria-label={label}>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: count }, (_, i) => (
          <JobCardSkeleton key={i} />
        ))}
      </ul>
    </div>
  );
}

export function SearchSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="rounded-[22px] bg-surface p-2.5 shadow-[0_12px_32px_rgba(23,32,51,0.12)] ring-1 ring-line">
      <div className="flex flex-wrap gap-2">
        <span className={`${block} h-[52px] flex-[2_1_240px] rounded-xl`} />
        <span className={`${block} h-[52px] flex-[2_1_300px] rounded-xl`} />
        <span className={`${block} h-[52px] flex-[1_0_110px] rounded-xl`} />
      </div>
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

/** Matches the jobs page's search field and filter button. */
export function JobSearchSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="flex gap-2 lg:gap-3">
      <span className={`${block} h-14.5 flex-1 lg:h-16`} />
      <span className={`${block} size-14.5 lg:h-16 lg:w-38`} />
    </div>
  );
}
