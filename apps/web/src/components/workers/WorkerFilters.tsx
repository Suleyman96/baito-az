import Link from "next/link";
import { professionGroups } from "@/config/professions";
import { DISTRICT_SLUGS } from "@/config/site";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { districtName, t } from "@/lib/format";
import { EXPERIENCE_STEPS, type WorkerFilters as Filters } from "@/lib/worker-filters";
import { FilterPanel, filterFieldClass } from "../FilterPanel";
import { SearchField } from "../SearchField";
import { buttonClass } from "../ui";

// Same look and behavior as the job filters: a plain GET form, so filters live in the URL

export function WorkerFilters({ lang, dict, filters, path = "/workers" }: { lang: Locale; dict: Dictionary; filters: Filters; /** The page that shows what was found */ path?: "/workers" | "/map/workers" }) {
  const w = dict.workers;
  const count = [filters.group, filters.profession, filters.district, filters.type, filters.exp, filters.pay || filters.payMax, filters.avail].filter(Boolean).length;
  // Professions of the chosen field only, so the list stays short
  const groups = filters.group ? professionGroups.filter((g) => g.slug === filters.group) : professionGroups;

  return (
    // key: remount when the filters change, so the fields always match the URL (as in the job filters)
    <form key={JSON.stringify({ ...filters, page: undefined })} action={`/${lang}${path}`} role="search" className="relative">
      <div className="flex pr-16.5 lg:pr-41">
        <SearchField dict={dict} defaultValue={filters.q} placeholder={w.searchPlaceholder} label={w.searchPlaceholder} />
      </div>
      <FilterPanel dict={dict} count={count}>
          <select name="group" defaultValue={filters.group ?? ""} aria-label={w.allGroups} className={filterFieldClass}>
            <option value="">{w.allGroups}</option>
            {professionGroups.map((g) => (
              <option key={g.slug} value={g.slug}>
                {g.name[lang]}
              </option>
            ))}
          </select>
          <select name="profession" defaultValue={filters.profession ?? ""} aria-label={w.allProfessions} className={filterFieldClass}>
            <option value="">{w.allProfessions}</option>
            {groups.map((g) => (
              <optgroup key={g.slug} label={g.name[lang]}>
                {g.items.map((i) => (
                  <option key={i.slug} value={i.slug}>
                    {i.name[lang]}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <select name="district" defaultValue={filters.district ?? ""} aria-label={dict.home.allDistricts} className={filterFieldClass}>
            <option value="">{dict.home.allDistricts}</option>
            {DISTRICT_SLUGS.map((d) => (
              <option key={d} value={d}>
                {districtName(dict, d)}
              </option>
            ))}
          </select>
          <select name="type" defaultValue={filters.type ?? ""} aria-label={dict.home.allTypes} className={filterFieldClass}>
            <option value="">{dict.home.allTypes}</option>
            <option value="ONE_DAY">{dict.jobType.ONE_DAY}</option>
            <option value="PART_TIME">{dict.jobType.PART_TIME}</option>
            <option value="FULL_TIME">{dict.jobType.FULL_TIME}</option>
          </select>
          <select name="exp" defaultValue={filters.exp?.toString() ?? ""} aria-label={w.anyExperience} className={filterFieldClass}>
            <option value="">{w.anyExperience}</option>
            {EXPERIENCE_STEPS.map((years) => (
              <option key={years} value={years}>
                {t(w.experienceAtLeast, { years })}
              </option>
            ))}
          </select>
          <select name="avail" defaultValue={filters.avail ?? ""} aria-label={w.anyAvailability} className={filterFieldClass}>
            <option value="">{w.anyAvailability}</option>
            <option value="now">{w.availNow}</option>
            <option value="weekdays">{w.availWeekdays}</option>
            <option value="weekends">{w.availWeekends}</option>
          </select>
          <select name="pay" defaultValue={filters.pay ?? ""} aria-label={dict.home.allPayTypes} className={filterFieldClass}>
              <option value="">{dict.home.allPayTypes}</option>
              <option value="MONTH">{dict.postJob.payMonth}</option>
              <option value="DAY">{dict.postJob.payDay}</option>
              <option value="HOUR">{dict.postJob.payHour}</option>
            </select>
          <input type="number" name="payMax" min={0.01} step={0.01} inputMode="decimal" defaultValue={filters.payMax} placeholder={w.payMax} aria-label={w.payMax} className={filterFieldClass} />
          <div className="flex flex-wrap gap-2.5 sm:col-span-2 lg:col-span-3">
            <button type="submit" className={`${buttonClass.primary} flex-1 sm:flex-none sm:px-8`}>
              {dict.applications.filter}
            </button>
            {(count > 0 || filters.q) && (
              <Link href={`/${lang}${path}`} className={buttonClass.secondary}>
                {dict.home.clear}
              </Link>
            )}
          </div>
      </FilterPanel>
      {filters.sort !== "relevance" && <input type="hidden" name="sort" value={filters.sort} />}
    </form>
  );
}
