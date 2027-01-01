import { Map } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ResultCount } from "@/components/ResultCount";
import { PageHeader } from "@/components/PageHeader";
import { CardGridSkeleton, JobSearchSkeleton } from "@/components/Skeletons";
import { buttonClass, EmptyState, pageClass, pillClass } from "@/components/ui";
import { WorkerCard } from "@/components/workers/WorkerCard";
import { WorkerFilters } from "@/components/workers/WorkerFilters";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { t } from "@/lib/format";
import { pageAddress } from "@/lib/page-address";
import { searchWorkers } from "@/lib/worker-directory";
import { hasWorkerFilters, parseWorkerFilters, workerFiltersHref, type WorkerFilters as Filters } from "@/lib/worker-filters";

export async function generateMetadata(): Promise<Metadata> {
  const { title, subtitle } = getDictionary(await getLocale()).workers;
  return { title, description: subtitle, alternates: await pageAddress("/workers") };
}

type SearchParams = PageProps<"/[lang]/workers">["searchParams"];

/** "İş axtaranlar": job seekers who chose to show their profile. */
export default async function WorkersPage({ searchParams }: PageProps<"/[lang]/workers">) {
  const lang = await getLocale();
  const dict = getDictionary(lang);

  return (
    <div className={pageClass}>
      <PageHeader title={dict.workers.title} subtitle={dict.workers.subtitle} />
      <Suspense fallback={<JobSearchSkeleton label={dict.home.loading} />}>
        <DirectorySearchForm lang={lang} dict={dict} searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<CardGridSkeleton label={dict.home.loading} />}>
        <Directory lang={lang} dict={dict} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function DirectorySearchForm({ lang, dict, searchParams }: { lang: Locale; dict: Dictionary; searchParams: SearchParams }) {
  return <WorkerFilters lang={lang} dict={dict} filters={parseWorkerFilters(await searchParams)} />;
}

async function Directory({ lang, dict, searchParams }: { lang: Locale; dict: Dictionary; searchParams: SearchParams }) {
  const filters = parseWorkerFilters(await searchParams);
  const { workers, total, pageCount } = await searchWorkers(filters);
  const w = dict.workers;

  return (
    <section className="space-y-4 lg:space-y-5">
        <Link href={workerFiltersHref(lang, filters, {}, "/map/workers")} className={buttonClass.small}>
          <Map className="size-5" aria-hidden />
          {dict.map.open}
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-title lg:text-heading"><ResultCount text={t(w.found, { count: total })} /></h2>
          <nav aria-label={w.sortLabel} className="flex flex-wrap items-center gap-2">
            <span className="text-small text-muted">{w.sortLabel}:</span>
            {(["relevance", "rating"] as const).map((sort) => (
              <Link key={sort} href={workerFiltersHref(lang, filters, { sort })} aria-current={filters.sort === sort ? "true" : undefined} className={pillClass}>
                {sort === "relevance" ? w.sortRelevance : w.sortRating}
              </Link>
            ))}
          </nav>
        </div>
        {total === 0 && !hasWorkerFilters(filters) ? (
          <EmptyState text={w.emptyAll}>
            <Link href={`/${lang}/jobs/new`} className={buttonClass.primary}>
              {dict.nav.postJob}
            </Link>
          </EmptyState>
        ) : workers.length === 0 ? (
          <EmptyState text={w.empty}>
            <Link href={`/${lang}/workers`} className={buttonClass.secondary}>
              {dict.home.clear}
            </Link>
          </EmptyState>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
            {workers.map((worker) => (
              <WorkerCard key={worker.id} worker={worker} lang={lang} dict={dict} />
            ))}
          </ul>
        )}
        {pageCount > 1 && <Pagination lang={lang} dict={dict} filters={filters} pageCount={pageCount} />}
    </section>
  );
}

function Pagination({ lang, dict, filters, pageCount }: { lang: Locale; dict: Dictionary; filters: Filters; pageCount: number }) {
  return (
    <nav aria-label={dict.home.pages} className="flex items-center justify-center gap-3 pt-4">
      {filters.page > 1 && (
        <Link href={workerFiltersHref(lang, filters, { page: filters.page - 1 })} className={buttonClass.secondary}>
          {dict.home.prev}
        </Link>
      )}
      <span className="text-sm text-muted">
        {filters.page} / {pageCount}
      </span>
      {filters.page < pageCount && (
        <Link href={workerFiltersHref(lang, filters, { page: filters.page + 1 })} className={buttonClass.secondary}>
          {dict.home.next}
        </Link>
      )}
    </nav>
  );
}
