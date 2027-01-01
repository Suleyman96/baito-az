import { Map } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AlertLink } from "@/components/jobs/AlertLink";
import { ChosenFilters, JobResults, JobSearchForm, JobTypeTabs } from "@/components/jobs/JobSearch";
import { JobRowsSkeleton } from "@/components/Skeletons";
import { buttonClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { filtersHref, parseJobFilters } from "@/lib/filters";
import { pageAddress } from "@/lib/page-address";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getDictionary(await getLocale()).jobsPage.title, alternates: await pageAddress("/jobs") };
}

type SearchParams = PageProps<"/[lang]/jobs">["searchParams"];

export default async function JobsPage({ searchParams }: PageProps<"/[lang]/jobs">) {
  const lang = await getLocale();
  const dict = getDictionary(lang);

  return (
    <div className="space-y-4 lg:space-y-6 lg:pb-10 lg:pt-3">
      <h1 className="text-heading lg:text-display">{dict.jobsPage.title}</h1>
      <JobSearchForm lang={lang} dict={dict} searchParams={searchParams} page="jobs" />
      <Suspense fallback={<JobRowsSkeleton label={dict.home.loading} />}>
        <JobSearch lang={lang} dict={dict} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function JobSearch({ lang, dict, searchParams }: { lang: Locale; dict: Dictionary; searchParams: SearchParams }) {
  const filters = parseJobFilters(await searchParams);
  const search = { lang, dict, filters, page: "jobs" as const };
  const tools = (
    <div className="flex flex-col gap-x-4 gap-y-3 lg:flex-row lg:items-center">
      <JobTypeTabs {...search} />
      <div className="flex flex-wrap gap-2">
        <Link href={filtersHref(lang, filters, {}, "map")} className={buttonClass.small}>
          <Map className="size-5" aria-hidden />
          {dict.map.open}
        </Link>
        <AlertLink lang={lang} dict={dict} filters={filters} />
      </div>
    </div>
  );
  return (
    <JobResults {...search} tools={tools} columns={2}>
      <ChosenFilters {...search} />
    </JobResults>
  );
}
