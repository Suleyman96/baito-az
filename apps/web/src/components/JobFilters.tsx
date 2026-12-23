import { SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { countPanelFilters, hasActiveFilters, type JobFilters as Filters } from "@/lib/filters";
import { districtName, t } from "@/lib/format";
import { LocationSelect } from "./LocationSelect";
import { SearchField } from "./SearchField";
import { buttonClass } from "./ui";

type Category = { id: number; slug: string };
type District = { id: number; slug: string };
type Place = { id: number; name: string };

const field =
  "min-h-13 w-full min-w-0 rounded-control border border-transparent bg-token-surface-muted px-3.5 py-2.5 text-base transition placeholder:text-token-text-placeholder focus-visible:outline-2 focus-visible:outline-accent";

// Plain GET form: works without JavaScript and keeps filters in the URL (shareable links)
export function JobFilters({
  lang,
  dict,
  filters,
  categories,
  districts,
  places,
}: {
  lang: Locale;
  dict: Dictionary;
  filters: Filters;
  categories: Category[];
  districts: District[];
  /** Places of the chosen district (filters.district), if any */
  places?: Place[];
}) {
  const h = dict.home;
  const count = countPanelFilters(filters);

  return (
    // key: navigating keeps this form mounted, and its fields only read defaultValue once.
    // Remounting when the filters change (e.g. "Clear filters", browser back) makes the fields match the URL
    <form key={JSON.stringify({ ...filters, page: undefined })} action={`/${lang}/jobs`} role="search" className="relative">
      {/* The filter button lies in the space on the right: it belongs to the <details> below, which opens under this row */}
      <div className="flex pr-16.5 lg:pr-41">
        <SearchField dict={dict} defaultValue={filters.q} placeholder={h.searchExample} />
      </div>

      <details>
        <summary
          aria-label={count ? t(h.filtersActive, { count }) : h.filters}
          title={h.filters}
          className="absolute right-0 top-0 flex size-14.5 cursor-pointer list-none items-center justify-center gap-2.5 rounded-control bg-token-action-strong font-bold text-token-on-action-strong transition hover:bg-token-action-strong/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent lg:h-16 lg:w-38 lg:rounded-card [&::-webkit-details-marker]:hidden"
        >
          <SlidersHorizontal className="size-5.5" aria-hidden />
          <span className="hidden lg:inline">{h.filters}</span>
          {count > 0 && (
            <span className="absolute -right-1.5 -top-1.5 flex size-6 items-center justify-center rounded-full border-2 border-background bg-brand text-caption font-bold text-on-brand">
              {count}
            </span>
          )}
        </summary>
        <div className="mt-3 grid gap-2.5 rounded-card border border-line bg-surface p-3 sm:grid-cols-2 sm:p-4 lg:grid-cols-3">
          <select name="type" defaultValue={filters.type ?? ""} aria-label={h.allTypes} className={field}>
            <option value="">{h.allTypes}</option>
            {/* One-day jobs first: they are the site's main offer */}
            <option value="ONE_DAY">{dict.jobType.ONE_DAY}</option>
            <option value="PART_TIME">{dict.jobType.PART_TIME}</option>
            <option value="FULL_TIME">{dict.jobType.FULL_TIME}</option>
          </select>
          <select name="category" defaultValue={filters.category ?? ""} aria-label={h.allCategories} className={field}>
            <option value="">{h.allCategories}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {dict.categories[c.slug as keyof Dictionary["categories"]] ?? c.slug}
              </option>
            ))}
          </select>
          <LocationSelect
            districts={districts.map((d) => ({ slug: d.slug, label: districtName(dict, d.slug) }))}
            district={filters.district}
            location={filters.location}
            places={places}
            labels={{ allDistricts: h.allDistricts, allVillages: h.allVillages, loadFailed: dict.errorPage.placesFailed }}
            className={field}
          />
          {/* Pay: a period plus an optional range; amounts without a period count as monthly */}
          <select name="pay" defaultValue={filters.pay ?? ""} aria-label={h.allPayTypes} className={field}>
            <option value="">{h.allPayTypes}</option>
            <option value="MONTH">{dict.postJob.payMonth}</option>
            <option value="DAY">{dict.postJob.payDay}</option>
            <option value="HOUR">{dict.postJob.payHour}</option>
            <option value="JOB">{dict.postJob.payJob}</option>
          </select>
          <div className="flex items-center gap-2">
            <input type="number" name="payMin" min={0.01} step={0.01} inputMode="decimal" defaultValue={filters.payMin} placeholder={h.payMin} aria-label={h.payMin} className={field} />
            <span className="text-muted" aria-hidden>
              –
            </span>
            <input type="number" name="payMax" min={0.01} step={0.01} inputMode="decimal" defaultValue={filters.payMax} placeholder={h.payMax} aria-label={h.payMax} className={field} />
          </div>
          <div className="flex flex-wrap gap-2.5 sm:col-span-2 lg:col-span-3">
            <button type="submit" className={`${buttonClass.primary} flex-1 sm:flex-none sm:px-8`}>
              {h.showResults}
            </button>
            {hasActiveFilters(filters) && (
              <Link href={`/${lang}/jobs`} className={buttonClass.secondary}>
                {h.clear}
              </Link>
            )}
          </div>
        </div>
      </details>
    </form>
  );
}
