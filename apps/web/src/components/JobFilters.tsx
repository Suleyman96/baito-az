import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { countPanelFilters, hasActiveFilters, type JobFilters as Filters, type SearchPage } from "@/lib/filters";
import { districtName } from "@/lib/format";
import { FilterPanel, filterFieldClass } from "./FilterPanel";
import { LocationSelect } from "./LocationSelect";
import { SearchField } from "./SearchField";
import { buttonClass } from "./ui";

type Category = { id: number; slug: string };
type District = { id: number; slug: string };
type Place = { id: number; name: string };

// Plain GET form: works without JavaScript and keeps filters in the URL (shareable links)
export function JobFilters({
  lang,
  dict,
  filters,
  categories,
  districts,
  places,
  page = "jobs",
}: {
  lang: Locale;
  dict: Dictionary;
  filters: Filters;
  categories: Category[];
  districts: District[];
  /** Places of the chosen district (filters.district), if any */
  places?: Place[];
  /** The page that shows the results */
  page?: SearchPage;
}) {
  const h = dict.home;
  const count = countPanelFilters(filters);

  return (
    // key: navigating keeps this form mounted, and its fields only read defaultValue once.
    // Remounting when the filters change (e.g. "Clear filters", browser back) makes the fields match the URL
    <form key={JSON.stringify({ ...filters, page: undefined })} action={`/${lang}/${page}`} role="search" className="relative">
      {/* The filter button lies in the space on the right: it belongs to FilterPanel, which opens under this row */}
      <div className="flex pr-16.5 lg:pr-41">
        <SearchField dict={dict} defaultValue={filters.q} placeholder={h.searchExample} />
      </div>

      <FilterPanel dict={dict} count={count}>
          <select name="type" defaultValue={filters.type ?? ""} aria-label={h.allTypes} className={filterFieldClass}>
            <option value="">{h.allTypes}</option>
            {/* One-day jobs first: they are the site's main offer */}
            <option value="ONE_DAY">{dict.jobType.ONE_DAY}</option>
            <option value="PART_TIME">{dict.jobType.PART_TIME}</option>
            <option value="FULL_TIME">{dict.jobType.FULL_TIME}</option>
          </select>
          <select name="category" defaultValue={filters.category ?? ""} aria-label={h.allCategories} className={filterFieldClass}>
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
            labels={{ allDistricts: h.allDistricts, allVillages: h.allVillages, loading: dict.home.loading, loadFailed: dict.errorPage.placesFailed }}
            className={filterFieldClass}
          />
          {/* Pay: a period plus an optional range; amounts without a period count as monthly */}
          <select name="pay" defaultValue={filters.pay ?? ""} aria-label={h.allPayTypes} className={filterFieldClass}>
            <option value="">{h.allPayTypes}</option>
            <option value="MONTH">{dict.postJob.payMonth}</option>
            <option value="DAY">{dict.postJob.payDay}</option>
            <option value="HOUR">{dict.postJob.payHour}</option>
            <option value="JOB">{dict.postJob.payJob}</option>
          </select>
          <div className="flex items-center gap-2">
            <input type="number" name="payMin" min={0.01} step={0.01} inputMode="decimal" defaultValue={filters.payMin} placeholder={h.payMin} aria-label={h.payMin} className={filterFieldClass} />
            <span className="text-muted" aria-hidden>
              –
            </span>
            <input type="number" name="payMax" min={0.01} step={0.01} inputMode="decimal" defaultValue={filters.payMax} placeholder={h.payMax} aria-label={h.payMax} className={filterFieldClass} />
          </div>
          <div className="flex flex-wrap gap-2.5 sm:col-span-2 lg:col-span-3">
            <button type="submit" className={`${buttonClass.primary} flex-1 sm:flex-none sm:px-8`}>
              {h.showResults}
            </button>
            {hasActiveFilters(filters) && (
              <Link href={`/${lang}/${page}`} className={buttonClass.secondary}>
                {h.clear}
              </Link>
            )}
          </div>
      </FilterPanel>
    </form>
  );
}
