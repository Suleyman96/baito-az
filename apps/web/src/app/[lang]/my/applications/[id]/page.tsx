import { Download, Eye, FileText, Mail, Phone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ActionForm } from "@/components/forms/ActionForm";
import { ApplicationStatusBadge } from "@/components/ApplicationStatusBadge";
import { Avatar } from "@/components/Avatar";
import { BackLink } from "@/components/BackLink";
import { PanelsSkeleton } from "@/components/Skeletons";
import { buttonClass, cardClass, cardPadding, Field, inputClass, linkClass, noticeClass, titleLinkClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { updateApplicationStatus } from "@/lib/application-actions";
import { RatingSummary } from "@/components/reviews/RatingSummary";
import { RefreshOnce } from "@/components/RefreshOnce";
import { getEmployerApplication, markApplicationSeen } from "@/lib/application-queries";
import { getRatingSummary } from "@/lib/review-queries";
import { EMPLOYER_STATUSES } from "@/lib/applications";
import { getCurrentUser } from "@/lib/auth/session";
import { formatFileSize, t } from "@/lib/format";
import { resumeUrl } from "@/lib/resumes";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getDictionary(await getLocale()).applications.titleEmployer };
}

export default async function ApplicationPage({ params }: PageProps<"/[lang]/my/applications/[id]">) {
  const lang = await getLocale();
  const dict = getDictionary(lang);

  return (
    <div className="space-y-4 lg:pb-10">
      <BackLink href={`/${lang}/my/applications`} label={dict.applications.back} />
      <Suspense fallback={<PanelsSkeleton label={dict.home.loading} />}>
        <Application lang={lang} dict={dict} params={params} />
      </Suspense>
    </div>
  );
}

const date = (lang: Locale, d: Date) => new Intl.DateTimeFormat(lang, { timeZone: "Asia/Baku", dateStyle: "medium", timeStyle: "short" }).format(d);

const day = (lang: Locale, d: Date) => new Intl.DateTimeFormat(lang, { timeZone: "Asia/Baku", dateStyle: "medium" }).format(d);

async function Application({ lang, dict, params }: { lang: Locale; dict: Dictionary; params: PageProps<"/[lang]/my/applications/[id]">["params"] }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/${lang}/login?next=${encodeURIComponent(`/${lang}/my/applications/${id}`)}`);
  // Only the employer of the job may see an application; for everyone else it does not exist
  const app = user.role === "EMPLOYER" ? await getEmployerApplication(user.id, id) : null;
  if (!app) notFound();
  const [summary, newHere] = await Promise.all([getRatingSummary(app.user.id), markApplicationSeen(user.id, app.id)]);

  const a = dict.applications;
  const withdrawn = app.status === "WITHDRAWN";
  const isPdf = app.resume?.mimeType === "application/pdf";

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-12">
      {newHere > 0 && <RefreshOnce />}
      <div className="min-w-0 space-y-8">
        {/* Applicant profile */}
        <section className="flex flex-wrap items-start gap-4 sm:gap-6">
          <Avatar name={app.user.name} imageId={app.user.avatarId} size="lg" />
          <div className="min-w-0 flex-1 basis-48">
            <p className="text-small text-muted">{a.applicant}</p>
            <h1 className="break-words text-heading lg:text-display">{app.user.name}</h1>
            <p className="text-small text-muted">{t(a.memberSince, { date: new Intl.DateTimeFormat(lang, { timeZone: "Asia/Baku", dateStyle: "medium" }).format(app.user.createdAt) })}</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-4">
              <RatingSummary summary={summary} dict={dict} />
              {/* Blocked and deleted people have no profile page (getWorkerProfile) */}
              {!app.user.blockedAt && !app.user.deletedAt && (
                <Link href={`/${lang}/workers/${app.user.id}`} className={linkClass}>
                  {a.viewProfile}
                </Link>
              )}
            </div>
          </div>
          <ApplicationStatusBadge status={app.status} label={a.status[app.status]} />
        </section>

        {withdrawn ? (
          <p className={noticeClass.info}>{t(a.withdrawnNotice, { date: day(lang, app.updatedAt) })}</p>
        ) : (
          <>
            <section className="space-y-2">
              <h2 className="text-title">{a.message}</h2>
              <p className="max-w-prose whitespace-pre-line break-words leading-relaxed">{app.message ?? <span className="text-muted">{a.noMessage}</span>}</p>
            </section>

            {/* CV: shown only here, behind the same check as the file itself */}
            <section className="space-y-3">
              <h2 className="text-title">{a.resume}</h2>
              {app.resume ? (
                <>
                  <div className="flex flex-wrap items-center gap-3 rounded-control bg-token-surface-subtle p-3.5">
                    <FileText className="size-5 text-brand" aria-hidden />
                    <span className="min-w-0 flex-1 basis-40 truncate font-bold">
                      {app.resume.fileName} <span className="font-medium text-muted">· {formatFileSize(app.resume.size)}</span>
                    </span>
                    {isPdf && (
                      <a href={resumeUrl(app.resume.id)} target="_blank" rel="noreferrer" className={buttonClass.secondary}>
                        <Eye className="size-4" aria-hidden />
                        {a.preview}
                      </a>
                    )}
                    <a href={resumeUrl(app.resume.id, true)} className={buttonClass.primary}>
                      <Download className="size-4" aria-hidden />
                      {a.download}
                    </a>
                  </div>
                  {isPdf ? (
                    <iframe src={resumeUrl(app.resume.id)} title={app.resume.fileName} className="h-[70vh] w-full rounded-control border border-line bg-surface-2" />
                  ) : (
                    <p className="text-small text-muted">{a.wordNote}</p>
                  )}
                </>
              ) : (
                <p className={noticeClass.info}>{a.noResume}</p>
              )}
            </section>
          </>
        )}
      </div>

      <aside className={`${cardClass} ${cardPadding} h-fit space-y-4 lg:sticky lg:top-24`}>
        <div>
          <p className="text-small text-muted">{a.appliedFor}</p>
          <Link href={`/${lang}/jobs/${app.job.id}`} className={`${titleLinkClass} break-words text-body-strong`}>
            {app.job.title}
          </Link>
          <p className="text-small text-muted">{t(a.appliedOn, { date: date(lang, app.createdAt) })}</p>
        </div>
        {/* Contact details are shown to the employer this person applied to */}
        {!withdrawn && (
          <div>
            <p className="text-small text-muted">{a.contacts}</p>
            {app.user.phone && (
              <a href={`tel:${app.user.phone}`} className={`${linkClass} flex!`}>
                <Phone className="size-4.5 shrink-0" aria-hidden />
                {app.user.phone}
              </a>
            )}
            {app.user.email && (
              <a href={`mailto:${app.user.email}`} className={`${linkClass} flex! break-all`}>
                <Mail className="size-4.5 shrink-0" aria-hidden />
                {app.user.email}
              </a>
            )}
          </div>
        )}
        {withdrawn ? null : app.status === "ACCEPTED" && app.job.status === "COMPLETED" ? (
          <p className="border-t border-line pt-4 text-small text-muted">{a.statusLocked}</p>
        ) : (
          <ActionForm action={updateApplicationStatus} className="space-y-3 border-t border-line pt-4">
            <input type="hidden" name="lang" value={lang} />
            <input type="hidden" name="id" value={app.id} />
            <Field label={a.changeStatus}>
              {/* After an answer React puts a form back to how it was drawn first: the key draws the list again with the saved status */}
              <select key={app.status} name="status" defaultValue={app.status} className={inputClass}>
                {EMPLOYER_STATUSES.filter((s) => s !== "ACCEPTED" || app.job.status !== "COMPLETED").map((s) => (
                  <option key={s} value={s}>
                    {a.status[s]}
                  </option>
                ))}
              </select>
            </Field>
            {app.job.status === "COMPLETED" && <p className="text-small text-muted">{a.acceptClosed}</p>}
            <button type="submit" className={`${buttonClass.primary} w-full`}>
              {a.save}
            </button>
          </ActionForm>
        )}
      </aside>
    </div>
  );
}
