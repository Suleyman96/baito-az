import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ActionForm } from "@/components/forms/ActionForm";
import { CategoryIcon, categoryTint } from "@/components/CategoryIcon";
import { CompleteJob } from "@/components/CompleteJob";
import { JobPay, WorkTime } from "@/components/JobPay";
import { NewBadge } from "@/components/NewBadge";
import { PageHeader } from "@/components/PageHeader";
import { ReactivateJob } from "@/components/ReactivateJob";
import { RefreshOnce } from "@/components/RefreshOnce";
import { PanelsSkeleton } from "@/components/Skeletons";
import { Badge, buttonClass, EmptyState, linkClass, noticeClass, pageClass, titleLinkClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUser } from "@/lib/auth/session";
import { formatPlace, formatRelativeDate, t } from "@/lib/format";
import { imageUrl } from "@/lib/images";
import { closeOwnJob, reopenOwnJob } from "@/lib/job-actions";
import { bakuDate, lastListedDay } from "@/lib/job-expiry";
import { jobToFormValues } from "@/lib/job-form";
import { markReviewsSeen } from "@/lib/job-review-queries";
import { getJobsByOwner } from "@/lib/jobs";
import { getJobIdsToReview } from "@/lib/review-queries";
import { isNew } from "@/lib/seen";
import { markRead } from "@/server/services/notifications";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getDictionary(await getLocale()).myJobs.title };
}

const STATUS_TONE = { PENDING: "warning", ACTIVE: "success", CLOSED: "neutral", REJECTED: "error", COMPLETED: "info", ARCHIVED: "neutral" } as const;

export default async function MyJobsPage({ searchParams }: PageProps<"/[lang]/my/jobs">) {
  const lang = await getLocale();
  const dict = getDictionary(lang);

  return (
    <div className={pageClass}>
      <PageHeader title={dict.myJobs.title}>
        <Link href={`/${lang}/jobs/new`} className={buttonClass.primary}>
          {dict.nav.postJob}
        </Link>
      </PageHeader>
      <Suspense fallback={<PanelsSkeleton label={dict.home.loading} heading={false} />}>
        <MyJobs lang={lang} dict={dict} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function MyJobs({
  lang,
  dict,
  searchParams,
}: {
  lang: Locale;
  dict: Dictionary;
  searchParams: PageProps<"/[lang]/my/jobs">["searchParams"];
}) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${lang}/login?next=${encodeURIComponent(`/${lang}/my/jobs`)}`);
  const [{ created, updated }, jobs, toReview] = await Promise.all([searchParams, getJobsByOwner(user.id), getJobIdsToReview(user.id)]);
  const newReviews = await markReviewsSeen(user.id);
  // Archived jobs say so in this list
  await markRead(user, { type: "JOB_ARCHIVED" });
  const now = new Date();
  const today = bakuDate(now);
  const longDate = new Intl.DateTimeFormat(lang, { timeZone: "Asia/Baku", dateStyle: "long" });
  // A Baku calendar date ("2026-11-10"), shown in the page's language
  const day = (date: string) => longDate.format(new Date(`${date}T12:00:00+04:00`));

  return (
    <>
      {newReviews > 0 && <RefreshOnce />}
      {(created || updated) && (
        <p role="status" className={noticeClass.success}>
          ✓ {created ? dict.myJobs.created : dict.manageJob.updated}
        </p>
      )}
      {jobs.length === 0 ? (
        <EmptyState text={dict.myJobs.empty} />
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {jobs.map((job) => {
            const completed = job.status === "COMPLETED";
            const canComplete = job.status === "ACTIVE" || job.status === "CLOSED" || job.status === "ARCHIVED";
            // Past its listing period: archived, or due for the next archive run (already off the site)
            const archived = job.status === "ARCHIVED" || (job.status === "ACTIVE" && job.expiresAt !== null && job.expiresAt <= now);
            // After an edit the decision is no longer about this text
            const newReview = job.status !== "PENDING" && job.notifications.some(({ readAt }) => isNew(readAt, now));
            const live = job.status === "ACTIVE" && !archived;
            // Reopening could not bring it back: reopenOwnJob refuses it too
            const started = job.employmentType === "ONE_DAY" && job.workStart !== null && job.workStart <= now;
            const emailStatus = job.archiveNotices[0]?.emailStatus;
            const title = <h2 id={`job-${job.id}`} className="break-words text-body-strong lg:text-title">{job.title}</h2>;
            return (
              <li key={job.id} className="flex gap-3.5 py-5 sm:gap-5">
                {/* The job's photo, or its category's drawing */}
                {job.images[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element -- our own image route with long caching
                  <img src={imageUrl(job.images[0].id)} alt="" loading="lazy" className="hidden size-16 shrink-0 rounded-tile object-cover sm:block" />
                ) : (
                  <span className="hidden size-16 shrink-0 items-center justify-center rounded-tile sm:flex" style={categoryTint(job.category.slug)}>
                    <CategoryIcon slug={job.category.slug} className="size-7.5" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  {/* Only published jobs have a public page */}
                  {live ? (
                    <Link href={`/${lang}/jobs/${job.id}`} className={titleLinkClass}>
                      {title}
                    </Link>
                  ) : (
                    title
                  )}
                  <div className="flex items-center gap-2">
                    {newReview && <NewBadge dict={dict} />}
                    <Badge result tone={STATUS_TONE[archived ? "ARCHIVED" : job.status]}>{dict.myJobs.status[archived ? "ARCHIVED" : job.status]}</Badge>
                  </div>
                </div>
                <p className="mt-1 text-small text-muted">
                  {dict.jobType[job.employmentType]} · {formatPlace(job.location, dict)} · {formatRelativeDate(job.createdAt, lang, now)}
                </p>
                <WorkTime job={job} lang={lang} dict={dict} className="mt-1 text-small font-semibold" />
                <p className="mt-1.5 text-body-strong">
                  <JobPay job={job} lang={lang} dict={dict} />
                </p>
                {live && job.expiresAt && (
                  <p className="mt-1 text-small text-muted">
                    {job.employmentType === "ONE_DAY" ? dict.postJob.oneDayNote : t(dict.myJobs.activeUntil, { date: day(lastListedDay(job.expiresAt)) })}
                  </p>
                )}
                {archived && (
                  <div className={`${noticeClass.info} mt-3 space-y-1`}>
                    <p>{t(dict.myJobs.archivedOn, { date: day(bakuDate(job.archivedAt ?? job.expiresAt ?? now)) })}</p>
                    {/* Whether the archive email went out; an unconfigured or failed email is never shown as sent */}
                    {emailStatus && <p>{dict.myJobs.archiveEmail[emailStatus]}</p>}
                  </div>
                )}
                {job.status === "REJECTED" && job.rejectReason && (
                  <p className={`${noticeClass.error} mt-3`}>
                    {t(dict.myJobs.reason, { reason: job.rejectReason })}
                  </p>
                )}

                {/* Applications to this job, with how many are still new */}
                <Link href={`/${lang}/my/applications?job=${job.id}`} className={`${linkClass} mt-1`}>
                  {job.applications.length === 0
                    ? dict.applications.noApplications
                    : t(dict.applications.count, { count: job.applications.length })}
                  {job.applications.some((x) => x.status === "NEW") && (
                    <Badge tone="info">{t(dict.applications.newCount, { count: job.applications.filter((x) => x.status === "NEW").length })}</Badge>
                  )}
                </Link>
                <div className="mt-2 flex flex-wrap gap-2">
                  {archived && (
                    <ReactivateJob
                      lang={lang}
                      jobId={job.id}
                      oneDay={job.employmentType === "ONE_DAY"}
                      today={today}
                      initial={job.employmentType === "ONE_DAY" ? pickDate(jobToFormValues(job)) : undefined}
                      dict={dict}
                      buttonClassName={`${buttonClass.small} bg-brand-soft! text-brand-strong!`}
                    />
                  )}
                  {/* Editing sends the job back to review; an archived one is usually reactivated instead */}
                  {!completed && (
                    <Link href={`/${lang}/jobs/${job.id}/edit`} className={buttonClass.small}>
                      {dict.manageJob.edit}
                    </Link>
                  )}
                  <Link href={`/${lang}/jobs/new?from=${job.id}`} className={buttonClass.small}>
                    {dict.manageJob.duplicate}
                  </Link>
                  {live && (
                    <ActionForm action={closeOwnJob}>
                      <input type="hidden" name="lang" value={lang} />
                      <input type="hidden" name="id" value={job.id} />
                      <button aria-describedby={`job-${job.id}`} className={buttonClass.small}>{dict.manageJob.close}</button>
                    </ActionForm>
                  )}
                  {job.status === "CLOSED" && !started && (
                    <ActionForm action={reopenOwnJob}>
                      <input type="hidden" name="lang" value={lang} />
                      <input type="hidden" name="id" value={job.id} />
                      <button aria-describedby={`job-${job.id}`} className={buttonClass.small}>
                        {dict.manageJob.reopen}
                      </button>
                    </ActionForm>
                  )}
                  {/* The work is done: opens reviews between the employer and the accepted workers */}
                  {canComplete && (
                    <CompleteJob
                      lang={lang}
                      dict={dict}
                      id={job.id}
                      jobTitle={job.title}
                      unanswered={job.applications.some((x) => x.status === "NEW" || x.status === "REVIEWED")}
                    />
                  )}
                  {toReview.has(job.id) && (
                    <Link href={`/${lang}/my/reviews`} className={`${buttonClass.small} bg-brand-soft! text-brand-strong!`}>
                      {dict.applications.writeReview}
                    </Link>
                  )}
                </div>
                {job.status === "CLOSED" && <p className="mt-2 text-small text-muted">{started ? dict.manageJob.reopenStarted : dict.manageJob.reopenNote}</p>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

const pickDate = (values: Record<string, string>) => ({ workDate: values.workDate ?? "", startTime: values.startTime ?? "" });
