import type { Dictionary } from "@/i18n/dictionaries";

/** Marks what the reader sees for the first time (isNew in src/lib/seen.ts) */
export function NewBadge({ dict }: { dict: Dictionary }) {
  return <span className="rounded-small bg-brand px-2.5 py-1 text-[13px] font-bold leading-4 text-on-brand">{dict.offers.new}</span>;
}
