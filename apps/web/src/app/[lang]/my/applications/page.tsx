import { FileText, Mail } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ApplicationStatusBadge } from "@/components/ApplicationStatusBadge";
import { EmailNews } from "@/components/auth/EmailNews";
import { Avatar } from "@/components/Avatar";
import { HiringNav } from "@/components/HiringNav";
import { MessageLink } from "@/components/messages/MessageLink";
import { PageHeader } from "@/components/PageHeader";
import { RefreshOnce } from "@/components/RefreshOnce";
import { PanelsSkeleton } from "@/components/Skeletons";
import { buttonClass, EmptyState, Field, inputClass, linkClass, noticeClass, pageClass, titleLinkClass } from "@/components/ui";
import { WithdrawApplication } from "@/components/WithdrawApplication";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { getEmployerApplications, getSeekerApplications, markAnswersSeen } from "@/lib/application-queries";
import { canWithdraw } from "@/lib/applications";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { mailer } from "@/lib/mailer";
import { t } from "@/lib/format";
import { getJobIdsToReview } from "@/lib/review-queries";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getDictionary(await getLocale()).nav.applications };
}

type SearchParams = PageProps<"/[lang]/my/applications">["searchParams"];

export default async function ApplicationsPage({ searchParams }: PageProps<"/[lang]/my/applications">) {
  const lang = await getLocale();
  const dict = getDictionary(lang);

  return (
    <Suspense fallback={<PanelsSkeleton label={dict.home.loading} />}>
      <Applications lang={lang} dict={dict} searchParams={searchParams} />
    </Suspense>
  );
}

async function Applications({ lang, dict, searchParams }: { lang: Locale; dict: Dictionary; searchParams: SearchParams }) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${lang}/login?next=${encodeURIComponent(`/${lang}/my/applications`)}`);
  if (user.role === "SEEKER") return <SeekerApplications lang={lang} dict={dict} userId={user.id} />;
  if (user.role === "EMPLOYER") return <EmployerApplications lang={lang} dict={dict} userId={user.id} searchParams={searchParams} />;
  redirect(`/${lang}/admin`);
}

const date = (lang: Locale, d: Date) => new Intl.DateTimeFormat(lang, { timeZone: "Asia/Baku", dateStyle: "medium" }).format(d);

async function SeekerApplications({ lang, dict, userId }: { lang: Locale; dict: Dictionary; userId: string }) {
  const a = dict.applications;
  const [applications, toReview] = await Promise.all([getSeekerApplications(userId), getJobIdsToReview({ id: userId, role: "SEEKER" })]);
  const newAnswers = await markAnswersSeen(userId);

  return (
    <div className={pageClass}>
      {newAnswers > 0 && <RefreshOnce />}
      <PageHeader title={a.titleSeeker} />
      <EmailNews lang={lang} t={dict.account} />
      {applications.length === 0 ? (
        <EmptyState text={a.emptySeeker}>
          <Link href={`/${lang}/jobs`} className={buttonClass.primary}>
            {a.browse}
          </Link>
        </EmptyState>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {applications.map((app) => (
            <li key={app.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-4">
              <div className="min-w-0 flex-1 basis-60">
                {app.job.hasPage ? (
                  <Link href={`/${lang}/jobs/${app.job.id}`} className={`${titleLinkClass} break-words text-body-strong`}>
                    {app.job.title}
                  </Link>
                ) : (
                  <p className="break-words text-body-strong">
                    {app.job.title}{" "}
                    <span className="text-small font-medium text-muted">· {app.job.status === "COMPLETED" ? a.jobCompleted : a.jobClosed}</span>
                  </p>
                )}
                <p className="mt-0.5 text-small text-muted">
                  {app.job.company.name} · {t(a.appliedOn, { date: date(lang, app.createdAt) })}
                  {app.resume && (
                    <span className="ml-2 inline-flex items-center gap-1">
                      <FileText className="size-3.5" aria-hidden />
                      {app.resume.fileName}
                    </span>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-3">
                {toReview.has(app.job.id) && (
                  <Link href={`/${lang}/my/reviews`} className={linkClass}>
                    {a.writeReview}
                  </Link>
                )}
                <ApplicationStatusBadge status={app.status} label={a.seekerStatus[app.status]} />
              </div>
              {app.work && (
                <div className="flex basis-full flex-wrap items-center gap-x-4 rounded-control bg-success-soft px-4 py-1.5 text-small">
                  <p className="py-1.5 font-semibold text-success">{a.hired}</p>
                  <MessageLink lang={lang} dict={dict} to={app.job.company.ownerId} name={app.job.company.name} />
                  <Link href={`/${lang}/my/work`} className={linkClass}>
                    {dict.work.seeDetails}
                    <span className="sr-only">: {app.job.title}</span>
                  </Link>
                </div>
              )}
              {canWithdraw(app.status, app.job.status) && (
                <div className="basis-full">
                  <WithdrawApplication lang={lang} dict={dict} id={app.id} jobTitle={app.job.title} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

async function EmployerApplications({ lang, dict, userId, searchParams }: { lang: Locale; dict: Dictionary; userId: string; searchParams: SearchParams }) {
  const a = dict.applications;
  const { job } = await searchParams;
  const jobId = typeof job === "string" && job ? job : undefined;
  const [applications, jobs] = await Promise.all([
    getEmployerApplications(userId, jobId),
    db.job.findMany({ where: { company: { ownerId: userId } }, orderBy: { createdAt: "desc" }, select: { id: true, title: true } }),
  ]);

  return (
    <div className={`${pageClass} mx-auto max-w-3xl`}>
      <PageHeader title={dict.nav.tabHiring} subtitle={a.subtitleEmployer} />
      <EmailNews lang={lang} t={dict.account} />
      <HiringNav lang={lang} dict={dict} userId={userId} current="applications" />
      {!mailer.configured && (
        <p className={`${noticeClass.info} flex items-start gap-2`}>
          <Mail className="mt-0.5 size-4 shrink-0" aria-hidden />
          {a.emailOff}
        </p>
      )}
      {jobs.length > 1 && (
        <form action={`/${lang}/my/applications`} className="flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1 sm:max-w-md">
            <Field label={a.filterJob}>
              <select name="job" defaultValue={jobId ?? ""} className={inputClass}>
                <option value="">{a.allJobs}</option>
                {jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.title}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <button type="submit" className={`${buttonClass.secondary} min-h-13`}>
            {a.filter}
          </button>
        </form>
      )}
      {applications.length === 0 ? (
        <EmptyState text={a.emptyEmployer} />
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {applications.map((app) => {
            const unseen = app.notifications.length === 0 || app.notifications.some(({ readAt }) => !readAt);
            return (
              <li key={app.id}>
                <Link href={`/${lang}/my/applications/${app.id}`} className={`group -mx-3 flex flex-wrap items-center gap-x-3.5 gap-y-2 rounded-control px-3 py-4 transition hover:bg-token-surface-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent ${unseen ? "bg-accent-tint" : ""}`}>
                  <Avatar name={app.user.name} imageId={app.user.avatarId} size="md" />
                  <span className="min-w-0 flex-1 basis-40">
                    <span className="flex flex-wrap items-center gap-2 text-body-strong group-hover:text-brand">
                      {app.user.name}
                      {unseen && <span className="rounded-small bg-brand px-2.5 py-1 text-[13px] font-bold leading-4 text-on-brand">{a.new}</span>}
                    </span>
                    <span className="block text-small text-muted">
                      {app.job.title} · {date(lang, app.createdAt)}
                      {app.resumeId && " · CV"}
                    </span>
                  </span>
                  <ApplicationStatusBadge status={app.status} label={a.status[app.status]} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
