import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActiveFilters } from "@/components/home/ActiveFilters";
import { JobList } from "@/components/JobCard";
import { JobFilters } from "@/components/JobFilters";
import { JobRowsSkeleton, JobSearchSkeleton } from "@/components/Skeletons";
import { buttonClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { db } from "@/lib/db";
import { matchingDistricts } from "@/lib/district-search";
import { filtersHref, hasActiveFilters, parseJobFilters, type JobFilters as Filters } from "@/lib/filters";
import { t } from "@/lib/format";
import { getDistrictPlaces, getFilterOptions, searchJobs } from "@/lib/jobs";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getDictionary(await getLocale()).jobsPage.title };
}

type SearchParams = PageProps<"/[lang]/jobs">["searchParams"];

export default async function JobsPage({ searchParams }: PageProps<"/[lang]/jobs">) {
  const lang = await getLocale();
  const dict = getDictionary(lang);

  return (
    <div className="space-y-4 lg:space-y-6 lg:pb-10 lg:pt-3">
      <h1 className="text-heading lg:text-display">{dict.jobsPage.title}</h1>
      {/* Filters and results depend on the query string, so they stream in at request time */}
      <Suspense fallback={<JobSearchSkeleton label={dict.home.loading} />}>
        <JobSearchForm lang={lang} dict={dict} searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<JobRowsSkeleton label={dict.home.loading} />}>
        <JobSearch lang={lang} dict={dict} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function JobSearchForm({ lang, dict, searchParams }: { lang: Locale; dict: Dictionary; searchParams: SearchParams }) {
  const filters = parseJobFilters(await searchParams);
  const [[categories, districts], places] = await Promise.all([
    getFilterOptions(),
    filters.district ? getDistrictPlaces(filters.district, filters.location) : undefined,
  ]);
  return <JobFilters lang={lang} dict={dict} filters={filters} categories={categories} districts={districts} places={places} />;
}

async function JobSearch({ lang, dict, searchParams }: { lang: Locale; dict: Dictionary; searchParams: SearchParams }) {
  const filters = parseJobFilters(await searchParams);
  const [{ jobs, total, pageCount }, village] = await Promise.all([
    searchJobs(filters, { districts: matchingDistricts(filters.q, dict) }),
    filters.location ? db.location.findUnique({ where: { id: filters.location }, select: { name: true } }) : null,
  ]);
  const now = new Date();

  return (
    <section className="space-y-3">
      <div className="flex flex-col gap-x-6 gap-y-3 lg:flex-row-reverse lg:items-center lg:justify-between">
        <JobTypeTabs lang={lang} dict={dict} filters={filters} />
        <h2 className="text-body tracking-normal! text-muted lg:tracking-tight! lg:text-heading lg:text-foreground">{t(dict.home.results, { count: total })}</h2>
      </div>
      {hasActiveFilters(filters) && <ActiveFilters lang={lang} dict={dict} filters={filters} villageName={village?.name} />}
      {jobs.length === 0 ? (
        <div className="space-y-4 py-10">
          <p className="text-title">{dict.home.noResults}</p>
          <Link href={`/${lang}/jobs`} className={buttonClass.secondary}>
            {dict.home.showAll}
          </Link>
        </div>
      ) : (
        <JobList jobs={jobs} lang={lang} dict={dict} now={now} />
      )}
      {pageCount > 1 && <Pagination lang={lang} dict={dict} filters={filters} pageCount={pageCount} />}
    </section>
  );
}

/** All / one-day / part-time / full-time: links that keep the other filters. Underlined on phones, pills on wide screens. */
function JobTypeTabs({ lang, dict, filters }: { lang: Locale; dict: Dictionary; filters: Filters }) {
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
              href={filtersHref(lang, filters, { type })}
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

function Pagination({ lang, dict, filters, pageCount }: { lang: Locale; dict: Dictionary; filters: Filters; pageCount: number }) {
  return (
    <nav aria-label={dict.home.pages} className="flex items-center justify-center gap-3 pt-4">
      {filters.page > 1 && (
        <Link href={filtersHref(lang, filters, { page: filters.page - 1 })} className={buttonClass.secondary}>
          {dict.home.prev}
        </Link>
      )}
      <span className="text-sm text-muted">
        {filters.page} / {pageCount}
      </span>
      {filters.page < pageCount && (
        <Link href={filtersHref(lang, filters, { page: filters.page + 1 })} className={buttonClass.secondary}>
          {dict.home.next}
        </Link>
      )}
    </nav>
  );
}
