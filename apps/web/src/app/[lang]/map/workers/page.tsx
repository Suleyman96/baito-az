import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { MapTabs } from "@/components/map/MapTabs";
import { WorkerMap } from "@/components/map/WorkerMap";
import { JobRowsSkeleton } from "@/components/Skeletons";
import { buttonClass, EmptyState } from "@/components/ui";
import { WorkerFilters } from "@/components/workers/WorkerFilters";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { t } from "@/lib/format";
import { getWorkerPins } from "@/lib/worker-directory";
import { hasWorkerFilters, parseWorkerFilters, workerFiltersHref } from "@/lib/worker-filters";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getDictionary(await getLocale()).workerMap.title };
}

type SearchParams = PageProps<"/[lang]/map/workers">["searchParams"];

/** The people of the directory on a map, each with their profession. The same filters as in the directory. */
export default async function WorkerMapPage({ searchParams }: PageProps<"/[lang]/map/workers">) {
  const lang = await getLocale();
  const dict = getDictionary(lang);

  return (
    <div className="space-y-3 lg:space-y-5 lg:pb-10 lg:pt-3">
      <h1 className="max-lg:sr-only lg:text-display">{dict.workerMap.title}</h1>
      <MapTabs lang={lang} dict={dict} current="workers" />
      <Suspense fallback={<JobRowsSkeleton label={dict.home.loading} />}>
        <MapSearch lang={lang} dict={dict} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function MapSearch({ lang, dict, searchParams }: { lang: Locale; dict: Dictionary; searchParams: SearchParams }) {
  const filters = parseWorkerFilters(await searchParams);
  const { pins, truncated } = await getWorkerPins(filters, lang, dict);
  const { map, mapControls, workerMap } = dict;
  const filtered = hasWorkerFilters(filters);

  return (
    <div className="space-y-3">
      <WorkerFilters lang={lang} dict={dict} filters={filters} path="/map/workers" />
      {truncated && (
        <p className="text-small text-muted">
          {t(workerMap.tooMany, { count: pins.length })}{" "}
          <Link href={workerFiltersHref(lang, filters)} className="font-bold text-token-text-link hover:underline">
            {dict.home.seeAll}
          </Link>
        </p>
      )}
      {pins.length === 0 ? (
        <EmptyState text={filtered ? dict.workers.empty : dict.workers.emptyAll}>
          <Link href={filtered ? `/${lang}/map/workers` : `/${lang}/jobs/new`} className={filtered ? buttonClass.secondary : buttonClass.primary}>
            {filtered ? dict.home.clear : dict.nav.postJob}
          </Link>
        </EmptyState>
      ) : (
        // Another search opens another map, which shows everyone it found
        <WorkerMap key={JSON.stringify(filters)} lang={lang} texts={{ map, mapControls, workerMap }} pins={pins} />
      )}
    </div>
  );
}
