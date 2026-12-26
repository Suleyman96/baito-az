import { Map } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { CategoryTiles } from "@/components/home/CategoryTiles";
import { EmployerHome } from "@/components/home/EmployerHome";
import { HomeSearch } from "@/components/home/HomeSearch";
import { ProfileReminder } from "@/components/home/ProfileReminder";
import { SectionHeading } from "@/components/home/SectionHeading";
import { VisitorQuestion, VisitorSwitch } from "@/components/home/VisitorChoice";
import { JobCard, JobList } from "@/components/JobCard";
import { getSaved } from "@/components/SaveJob";
import { HomeSkeleton, JobCardsSkeleton, JobRowsSkeleton } from "@/components/Skeletons";
import { buttonClass } from "@/components/ui";
import { hasLocale, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUser } from "@/lib/auth/session";
import { filtersHref, hasActiveFilters, parseJobFilters } from "@/lib/filters";
import { getHomeChoice } from "@/lib/home-choice";
import { HAS_MAP } from "@/lib/google-maps";
import { getUpcomingOneDayJobs, searchJobs } from "@/lib/jobs";
import { pageAddress } from "@/lib/page-address";
import { getOwnProfileState } from "@/lib/worker-directory";

const LATEST_COUNT = 8;
// The phone strip scrolls through all of them; wide screens show one row of four
const ONE_DAY_COUNT = 8;
const ONE_DAY_STRIP = "-mx-5 flex gap-3 overflow-x-auto px-5 py-1 [scrollbar-width:none] sm:-mx-8 sm:px-8 lg:mx-0 lg:grid lg:grid-cols-4 lg:gap-4 lg:overflow-visible lg:px-0";

export async function generateMetadata(): Promise<Metadata> {
  return { alternates: await pageAddress("") };
}

export default async function HomePage({ params, searchParams }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = getDictionary(lang);

  return (
    <div className="space-y-7 lg:space-y-12 lg:pb-10 lg:pt-5">
      <Suspense>
        <OldSearchLinks lang={lang} searchParams={searchParams} />
      </Suspense>

      {/* Neither view is the fallback: an employer would see vacancies flash by, a job seeker the workers */}
      <Suspense fallback={<HomeSkeleton label={dict.home.loading} />}>
        <RoleHome lang={lang} dict={dict} />
      </Suspense>
    </div>
  );
}

/** Employers see workers and their own jobs, other accounts vacancies. A visitor says which of the two they want. */
async function RoleHome({ lang, dict }: { lang: Locale; dict: Dictionary }) {
  const user = await getCurrentUser();
  if (!user) {
    const choice = await getHomeChoice();
    if (!choice) return <JobsHome question={<VisitorQuestion dict={dict} />} lang={lang} dict={dict} />;
    return (
      <>
        <VisitorSwitch current={choice} dict={dict} />
        {choice === "workers" ? <EmployerHome lang={lang} dict={dict} /> : <JobsHome lang={lang} dict={dict} />}
      </>
    );
  }
  if (user.role === "EMPLOYER") return <EmployerHome userId={user.id} lang={lang} dict={dict} />;
  // Known before the page shows, so the reminder does not push the jobs down later
  const profile = user.role === "SEEKER" ? await getOwnProfileState(user.id) : "visible";
  return <JobsHome reminder={profile !== "visible" && <ProfileReminder profile={profile} lang={lang} dict={dict} />} lang={lang} dict={dict} />;
}

function JobsHome({ question, reminder, lang, dict }: { /** Below the title */ question?: ReactNode; /** Below the search */ reminder?: ReactNode; lang: Locale; dict: Dictionary }) {
  return (
    <>
      <section className="space-y-4">
        <h1 className="text-display lg:mb-6 lg:text-hero">{dict.home.title}</h1>
        {question}
        <HomeSearch lang={lang} dict={dict} />
        {/* Phones have the map in the bar at the bottom */}
        {HAS_MAP && (
          <Link href={`/${lang}/map`} className={`${buttonClass.small} max-md:hidden`}>
            <Map className="size-5" aria-hidden />
            {dict.map.open}
          </Link>
        )}
        <CategoryTiles lang={lang} dict={dict} />
      </section>

      {reminder}

      {/* One-day jobs are the site's main offer, so they come first */}
      <section className="space-y-1.5 lg:space-y-3">
        <SectionHeading title={dict.home.oneDayTitle} href={filtersHref(lang, {}, { type: "ONE_DAY" })} seeAll={dict.home.seeAll} />
        <Suspense fallback={<JobCardsSkeleton label={dict.home.loading} className={ONE_DAY_STRIP} />}>
          <OneDayJobs lang={lang} dict={dict} />
        </Suspense>
      </section>

      <section>
        <SectionHeading title={dict.home.latest} href={`/${lang}/jobs`} seeAll={dict.home.seeAll} />
        <Suspense fallback={<JobRowsSkeleton label={dict.home.loading} />}>
          <LatestJobs lang={lang} dict={dict} />
        </Suspense>
      </section>
    </>
  );
}

/** Search results used to live on the home page; old shared links like /az?district=sheki move to the jobs page. */
async function OldSearchLinks({ lang, searchParams }: { lang: Locale; searchParams: PageProps<"/[lang]">["searchParams"] }) {
  const filters = parseJobFilters(await searchParams);
  if (hasActiveFilters(filters)) redirect(filtersHref(lang, filters, { page: filters.page }));
  return null;
}

async function OneDayJobs({ lang, dict }: { lang: Locale; dict: Dictionary }) {
  const oneDay = await getUpcomingOneDayJobs(ONE_DAY_COUNT);
  if (oneDay.length === 0) {
    // Kept on the page even when empty: employers see where their one-day job would appear
    return (
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-card bg-token-surface-subtle p-5">
        <p className="text-muted">{dict.home.oneDayEmpty}</p>
        <Link href={`/${lang}/jobs/new`} className={buttonClass.secondary}>
          {dict.home.oneDayPost}
        </Link>
      </div>
    );
  }
  const saved = getSaved(oneDay.map((job) => job.id));
  return (
    <ul className={ONE_DAY_STRIP}>
      {oneDay.map((job) => (
        <li key={job.id} className="w-65.5 shrink-0 lg:w-auto lg:min-w-0 lg:nth-[n+5]:hidden">
          <JobCard job={job} lang={lang} dict={dict} saved={saved} next={`/${lang}`} />
        </li>
      ))}
    </ul>
  );
}

async function LatestJobs({ lang, dict }: { lang: Locale; dict: Dictionary }) {
  // One-day jobs too, although they have their own section above: that one starts with the soonest, so a new job
  // for a later day may not be in it
  const { jobs } = await searchJobs(parseJobFilters({}));
  if (jobs.length === 0) return <p className="rounded-card bg-token-surface-subtle p-5 text-muted">{dict.home.latestEmpty}</p>;
  const latest = jobs.slice(0, LATEST_COUNT);
  return <JobList jobs={latest} lang={lang} dict={dict} saved={getSaved(latest.map((job) => job.id))} next={`/${lang}`} />;
}
