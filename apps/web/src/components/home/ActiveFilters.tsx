import { X } from "lucide-react";
import Link from "next/link";
import { site } from "@/config/site";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { filtersHref, type JobFilters, type SearchPage } from "@/lib/filters";
import { districtName, formatAmount, t } from "@/lib/format";

/** Applied filters as chips; × removes one, "Clear" removes all. */
export function ActiveFilters({ lang, dict, filters, villageName, page = "jobs" }: { lang: Locale; dict: Dictionary; filters: JobFilters; villageName?: string; page?: SearchPage }) {
  const payLabel = { MONTH: dict.postJob.payMonth, DAY: dict.postJob.payDay, HOUR: dict.postJob.payHour, JOB: dict.postJob.payJob };
  const min = filters.payMin && formatAmount(filters.payMin, lang);
  const max = filters.payMax && formatAmount(filters.payMax, lang);
  // "200–500 ₼", "200+ ₼" or "≤ 500 ₼"
  const range = min && max ? `${min}–${max} ${site.currency}` : min ? `${min}+ ${site.currency}` : max ? `≤ ${max} ${site.currency}` : "";

  const chips: { key: string; label: string; remove: Partial<Record<keyof JobFilters, undefined>> }[] = [];
  if (filters.q) chips.push({ key: "q", label: `“${filters.q}”`, remove: { q: undefined } });
  if (filters.type) chips.push({ key: "type", label: dict.jobType[filters.type], remove: { type: undefined } });
  if (filters.category) {
    const label = dict.categories[filters.category as keyof Dictionary["categories"]] ?? filters.category;
    chips.push({ key: "category", label, remove: { category: undefined } });
  }
  if (filters.district) chips.push({ key: "district", label: districtName(dict, filters.district), remove: { district: undefined, location: undefined } });
  if (filters.location && villageName) chips.push({ key: "location", label: villageName, remove: { location: undefined } });
  if (filters.pay) {
    chips.push({ key: "pay", label: [payLabel[filters.pay], range].filter(Boolean).join(" · "), remove: { pay: undefined, payMin: undefined, payMax: undefined } });
  }
  if (chips.length === 0) return null;

  return (
    <ul className="flex flex-wrap items-center gap-2">
      {chips.map((c) => (
        <li key={c.key}>
          <Link
            href={filtersHref(lang, filters, c.remove, page)}
            aria-label={t(dict.home.removeFilter, { name: c.label })}
            className="inline-flex items-center gap-1.5 min-h-11 rounded-full border border-transparent bg-brand-soft py-1.5 pl-4 pr-3 text-small font-bold text-brand-strong hover:border-accent"
          >
            {c.label}
            <X className="size-3.5" aria-hidden />
          </Link>
        </li>
      ))}
      <li>
        <Link href={`/${lang}/${page}`} className="inline-flex min-h-11 items-center px-2 text-small font-bold text-brand underline-offset-4 hover:underline">
          {dict.home.clear}
        </Link>
      </li>
    </ul>
  );
}
