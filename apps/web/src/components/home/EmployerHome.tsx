import { ArrowRight, CirclePlus, Map } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { shownStatus, STATUS_TONE } from "@/components/jobs/job-status";
import { CardGridSkeleton, PanelsSkeleton } from "@/components/Skeletons";
import { Badge, buttonClass, EmptyState, linkClass, pillClass } from "@/components/ui";
import { WorkerCard } from "@/components/workers/WorkerCard";
import { professionName } from "@/config/professions";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { getUnseenApplicationCount } from "@/lib/application-queries";
import { t } from "@/lib/format";
import { getLatestOwnJobs } from "@/lib/jobs";
import { getLatestWorkers } from "@/lib/worker-directory";
import { workerFiltersHref } from "@/lib/worker-filters";
import { HomeSearch } from "./HomeSearch";
import { SectionHeading } from "./SectionHeading";

/** Shortcuts to the workers' list, for the work most often offered here */
const PROFESSIONS = ["waiter", "cook", "sales_assistant", "driver", "laborer", "farm_worker", "cleaner", "babysitter"];
// Phones show the first four
const WORKER_COUNT = 6;
const JOB_COUNT = 3;

type Props = { lang: Locale; dict: Dictionary };

/**
 * The home page of an employer: who can work for them, who has applied, and their own jobs. It marks nothing as seen.
 * A visitor who looks for workers has no `userId`: they are invited to post a job instead.
 */
export function EmployerHome({ userId, lang, dict }: Props & { userId?: string }) {
  return (
    <>
      <section className="space-y-4">
        <h1 className="text-display lg:mb-6 lg:text-hero">{dict.home.titleEmployer}</h1>
        <HomeSearch lang={lang} dict={dict} find="workers" />
        {/* Also on phones: an employer's bar at the bottom has no map */}
        <Link href={`/${lang}/map/workers`} className={buttonClass.small}>
          <Map className="size-5" aria-hidden />
          {dict.map.open}
        </Link>
        <nav aria-label={dict.workers.professions}>
          <ul className="-mx-5 flex gap-2 overflow-x-auto px-5 py-1 [scrollbar-width:none] sm:-mx-8 sm:px-8 lg:mx-0 lg:flex-wrap lg:px-0">
            {PROFESSIONS.map((profession) => (
              <li key={profession} className="shrink-0">
                <Link href={workerFiltersHref(lang, {}, { profession })} className={pillClass}>
                  {professionName(profession, lang)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        {userId ? (
          <>
            <Suspense>
              <NewApplications userId={userId} lang={lang} dict={dict} />
            </Suspense>
            {/* Wide screens have it in the header, phones in the tab bar */}
            <Link href={`/${lang}/jobs/new`} className={`${buttonClass.strong} w-full max-md:hidden lg:hidden`}>
              <CirclePlus className="size-5" aria-hidden />
              {dict.nav.postJob}
            </Link>
          </>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-card bg-accent-tint p-5">
            <p className="min-w-60 flex-1 text-body-strong">{dict.home.visitorPost}</p>
            <Link href={`/${lang}/jobs/new`} className={buttonClass.primary}>
              {dict.nav.postJob}
            </Link>
          </div>
        )}
      </section>

      <section className="space-y-1.5 lg:space-y-3">
        <SectionHeading title={dict.nav.workers} href={`/${lang}/workers`} seeAll={dict.home.seeAll} />
        <Suspense fallback={<CardGridSkeleton label={dict.home.loading} />}>
          <Workers invited={!userId} lang={lang} dict={dict} />
        </Suspense>
      </section>

      {userId && (
        <section className="space-y-1.5 lg:space-y-3">
          <SectionHeading title={dict.myJobs.title} href={`/${lang}/my/jobs`} seeAll={dict.home.seeAll} />
          <Suspense fallback={<PanelsSkeleton label={dict.home.loading} heading={false} />}>
            <OwnJobs userId={userId} lang={lang} dict={dict} />
          </Suspense>
        </section>
      )}
    </>
  );
}

async function NewApplications({ userId, lang, dict }: Props & { userId: string }) {
  const count = await getUnseenApplicationCount(userId);
  if (count === 0) return null;
  return (
    <Link
      href={`/${lang}/my/applications`}
      className="flex min-h-13 items-center justify-between gap-3 rounded-control bg-accent-tint px-4 py-3 text-body-strong hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        {dict.applications.titleEmployer} <Badge tone="info">{t(dict.applications.newCount, { count })}</Badge>
      </span>
      <ArrowRight className="size-5 shrink-0" aria-hidden />
    </Link>
  );
}

/** `invited`: the invitation to post a job is already above */
async function Workers({ invited, lang, dict }: Props & { invited: boolean }) {
  const workers = await getLatestWorkers(WORKER_COUNT);
  if (workers.length === 0) {
    return (
      <EmptyState text={dict.workers.emptyAll}>
        {!invited && (
          <Link href={`/${lang}/jobs/new`} className={buttonClass.primary}>
            {dict.nav.postJob}
          </Link>
        )}
      </EmptyState>
    );
  }
  return (
    <ul className="grid gap-3 max-sm:[&>li:nth-child(n+5)]:hidden sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
      {workers.map((worker) => (
        <WorkerCard key={worker.id} worker={worker} lang={lang} dict={dict} />
      ))}
    </ul>
  );
}

async function OwnJobs({ userId, lang, dict }: Props & { userId: string }) {
  const jobs = await getLatestOwnJobs(userId, JOB_COUNT);
  if (jobs.length === 0) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-card bg-token-surface-subtle p-5">
        <p className="text-muted">{dict.myJobs.empty}</p>
        <Link href={`/${lang}/jobs/new`} className={buttonClass.secondary}>
          {dict.nav.postJob}
        </Link>
      </div>
    );
  }
  const now = new Date();
  return (
    <ul className="divide-y divide-line border-y border-line">
      {jobs.map((job) => {
        const status = shownStatus(job, now);
        const unanswered = job.applications.filter((application) => application.status === "NEW").length;
        return (
          <li key={job.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
            <h3 id={`own-${job.id}`} className="min-w-0 break-words text-body-strong">
              {job.title}
            </h3>
            <Badge tone={STATUS_TONE[status]}>{dict.myJobs.status[status]}</Badge>
            <Link href={`/${lang}/my/applications?job=${job.id}`} aria-describedby={`own-${job.id}`} className={`${linkClass} w-full`}>
              {job.applications.length === 0 ? dict.applications.noApplications : t(dict.applications.count, { count: job.applications.length })}{" "}
              {unanswered > 0 && <Badge tone="info">{t(dict.applications.newCount, { count: unanswered })}</Badge>}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
