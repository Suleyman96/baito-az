import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { ActiveFilters } from "@/components/home/ActiveFilters";
import { JobList } from "@/components/JobCard";
import { JobFilters } from "@/components/JobFilters";
import { KeepFocus } from "@/components/KeepFocus";
import { Pagination } from "@/components/Pagination";
import { ResultCount } from "@/components/ResultCount";
import { getSaved } from "@/components/SaveJob";
import { JobSearchSkeleton } from "@/components/Skeletons";
import { buttonClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { db } from "@/lib/db";
import { filtersHref, hasActiveFilters, parseJobFilters, type JobFilters as Filters, type SearchPage } from "@/lib/filters";
import { t } from "@/lib/format";
import { getDistrictPlaces, getFilterOptions, searchJobs } from "@/lib/jobs";

// The parts of a job search that the job list and the map share. `page`: which of the two they lead to

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

type SearchFormProps = { lang: Locale; dict: Dictionary; searchParams: SearchParams; page: SearchPage };

/** Search field and filters. They depend on the query string, so they stream in at request time. */
export function JobSearchForm(props: SearchFormProps) {
  return (
    <Suspense fallback={<JobSearchSkeleton label={props.dict.home.loading} />}>
      <LoadedForm {...props} />
    </Suspense>
  );
}

async function LoadedForm({ lang, dict, searchParams, page }: SearchFormProps) {
  const filters = parseJobFilters(await searchParams);
  const [[categories, districts], places] = await Promise.all([
    getFilterOptions(),
    filters.district ? getDistrictPlaces(filters.district, filters.location) : undefined,
  ]);
  return <JobFilters lang={lang} dict={dict} filters={filters} categories={categories} districts={districts} places={places} page={page} />;
}

type ResultsProps = { lang: Locale; dict: Dictionary; filters: Filters; page: SearchPage };

/** The chosen filters as chips */
export async function ChosenFilters({ lang, dict, filters, page }: ResultsProps) {
  if (!hasActiveFilters(filters)) return null;
  const village = filters.location ? await db.location.findUnique({ where: { id: filters.location }, select: { name: true } }) : null;
  return (
    <KeepFocus>
      <ActiveFilters lang={lang} dict={dict} filters={filters} villageName={village?.name} page={page} />
    </KeepFocus>
  );
}

/** The number of jobs found, `children`, one page of the jobs and links to the others. `columns`: how many on wide screens */
export async function JobResults({ lang, dict, filters, page, tools, columns, children }: ResultsProps & { tools?: ReactNode; columns: 1 | 2; children?: ReactNode }) {
  const { jobs, total, pageCount } = await searchJobs(filters);
  const now = new Date();

  return (
    <section className="space-y-3">
      <div className="flex flex-col gap-x-6 gap-y-3 lg:flex-row-reverse lg:items-center lg:justify-between">
        {tools}
        <h2 className="text-body tracking-normal! text-muted lg:tracking-tight! lg:text-heading lg:text-foreground"><ResultCount text={t(dict.home.results, { count: total })} /></h2>
      </div>
      {children}
      {jobs.length === 0 ? (
        <div className="space-y-4 py-10">
          <div className="space-y-1">
            <p className="text-title">{dict.home.noResults}</p>
            {hasActiveFilters(filters) && <p className="text-muted">{dict.home.noResultsHint}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            {(filters.district || filters.location) && (
              // A village goes with its district
              <Link href={filtersHref(lang, filters, { district: undefined, location: undefined }, page)} className={buttonClass.primary}>
                {dict.home.searchAllDistricts}
              </Link>
            )}
            <Link href={`/${lang}/${page}`} className={buttonClass.secondary}>
              {dict.home.showAll}
            </Link>
          </div>
        </div>
      ) : (
        <JobList jobs={jobs} lang={lang} dict={dict} now={now} columns={columns} saved={getSaved(jobs.map((job) => job.id))} next={filtersHref(lang, filters, { page: filters.page }, page)} />
      )}
      <Pagination dict={dict} page={filters.page} pageCount={pageCount} href={(number) => filtersHref(lang, filters, { page: number }, page)} />
    </section>
  );
}

/** All / one-day / part-time / full-time: links that keep the other filters. Underlined on phones, pills on wide screens. */
export function JobTypeTabs({ lang, dict, filters, page }: ResultsProps) {
  const tabs = [
    { type: undefined, label: dict.home.anyType },
    ...(["ONE_DAY", "PART_TIME", "FULL_TIME"] as const).map((type) => ({ type, label: dict.jobType[type] })),
  ];
  return (
    <nav aria-label={dict.home.typeLabel} className="-mx-5 overflow-x-auto px-5 [scrollbar-width:none] sm:mx-0 sm:px-0 lg:overflow-visible">
      <ul className="flex gap-5 lg:gap-2">
        {tabs.map(({ type, label }) => (
          <li key={label} className="shrink-0">
            <Link
              href={filtersHref(lang, filters, { type }, page)}
              aria-current={filters.type === type ? "true" : undefined}
              className="flex min-h-11 min-w-11 items-center border-b-2 border-transparent text-label text-muted transition hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent aria-[current]:border-brand aria-[current]:text-foreground lg:justify-center lg:rounded-full lg:border-0 lg:bg-token-surface-muted lg:px-4.5 lg:text-foreground lg:hover:bg-line lg:focus-visible:outline-offset-2 lg:aria-[current]:bg-token-action-strong lg:aria-[current]:text-token-on-action-strong"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
