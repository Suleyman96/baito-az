import type { Metadata } from "next";
import { Suspense } from "react";
import { ChosenFilters, JobResults, JobSearchForm, JobTypeTabs } from "@/components/jobs/JobSearch";
import { JobMap } from "@/components/map/JobMap";
import { MapTabs } from "@/components/map/MapTabs";
import { getAllSaved } from "@/components/SaveJob";
import { JobRowsSkeleton } from "@/components/Skeletons";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { db } from "@/lib/db";
import { filtersHref, parseJobFilters, type JobFilters } from "@/lib/filters";
import { apiFilters } from "@/lib/map/api";
import { azerbaijan, districtRegion, nearbyRegion, type Region } from "@/lib/map/areas";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getDictionary(await getLocale()).map.title };
}

type SearchParams = PageProps<"/[lang]/map">["searchParams"];

/** The job list beside a map. The same filters as on the jobs page, so a search can move between the two. */
export default async function MapPage({ searchParams }: PageProps<"/[lang]/map">) {
  const lang = await getLocale();
  const dict = getDictionary(lang);

  return (
    <div className="space-y-3 lg:space-y-5 lg:pb-10 lg:pt-3">
      <h1 className="max-lg:sr-only lg:text-display">{dict.map.title}</h1>
      <MapTabs lang={lang} dict={dict} current="jobs" />
      <JobSearchForm lang={lang} dict={dict} searchParams={searchParams} page="map" />
      <Suspense fallback={<JobRowsSkeleton label={dict.home.loading} />}>
        <MapSearch lang={lang} dict={dict} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function MapSearch({ lang, dict, searchParams }: { lang: Locale; dict: Dictionary; searchParams: SearchParams }) {
  const filters = parseJobFilters(await searchParams);
  const start = await startRegion(filters);
  const search = { lang, dict, filters, page: "map" as const };
  const { map, mapControls, job, jobType, districts, saved } = dict;

  return (
    <div className="space-y-3">
      <ChosenFilters {...search} />
      <JobMap
        lang={lang}
        texts={{ map, mapControls, job, jobType, districts, saved, retry: dict.errorPage.retry, loading: dict.home.loading, unavailableJob: dict.apply.errors.jobUnavailable, noResults: dict.home.noResults }}
        filters={apiFilters(filters)}
        start={start}
        tabs={<JobTypeTabs {...search} />}
        saved={getAllSaved()}
        next={filtersHref(lang, filters, {}, "map")}
      >
        {/* All jobs of the search, for as long as there is no map, and for good when it cannot open */}
        <Suspense fallback={<JobRowsSkeleton label={dict.home.loading} />}>
          <JobResults {...search} columns={1} />
        </Suspense>
      </JobMap>
    </div>
  );
}

/** Where the map opens: at the chosen village or district, otherwise the whole country. */
async function startRegion({ district, location }: JobFilters): Promise<Region> {
  if (!district && !location) return azerbaijan;
  const point = { latitude: true, longitude: true } as const;
  const [village, town] = await Promise.all([
    location ? db.location.findUnique({ where: { id: location }, select: point }) : null,
    district ? db.district.findUnique({ where: { slug: district }, select: point }) : null,
  ]);
  if (village?.latitude != null && village.longitude !== null) return nearbyRegion({ latitude: village.latitude, longitude: village.longitude });
  if (town?.latitude != null && town.longitude !== null) return districtRegion({ latitude: town.latitude, longitude: town.longitude });
  return azerbaijan;
}
