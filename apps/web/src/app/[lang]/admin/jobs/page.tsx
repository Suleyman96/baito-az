import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActionForm } from "@/components/forms/ActionForm";
import { JobPay, WorkTime } from "@/components/JobPay";
import { PageHeader } from "@/components/PageHeader";
import { PanelsSkeleton } from "@/components/Skeletons";
import { Badge, buttonClass, cardClass, cardPadding, dangerHover, EmptyState, Field, inputClass, noticeClass, pillClass, titleLinkClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { ADMIN_JOB_TABS, getAdminJobs, parseAdminJobsQuery, type AdminJobTab } from "@/lib/admin";
import { requireAdminPage } from "@/lib/admin-guard";
import { formatPlace, formatRelativeDate, t } from "@/lib/format";
import { imageUrl } from "@/lib/images";
import { closeJob, reviewJob } from "@/lib/job-actions";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getDictionary(await getLocale()).admin.nav.jobs };
}

export default async function AdminJobsPage({ searchParams }: PageProps<"/[lang]/admin/jobs">) {
  const lang = await getLocale();
  const dict = getDictionary(lang);

  return (
    <div className="space-y-6">
      <PageHeader title={dict.admin.nav.jobs} />
      <Suspense fallback={<PanelsSkeleton label={dict.home.loading} heading={false} />}>
        <AdminJobs lang={lang} dict={dict} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function AdminJobs({
  lang,
  dict,
  searchParams,
}: {
  lang: Locale;
  dict: Dictionary;
  searchParams: PageProps<"/[lang]/admin/jobs">["searchParams"];
}) {
  await requireAdminPage();
  const query = parseAdminJobsQuery(await searchParams);
  const { jobs, counts } = await getAdminJobs(query);
  const a = dict.admin;
  const now = new Date();
  const tabHref = (tab: AdminJobTab) => `/${lang}/admin/jobs?tab=${tab}${query.q ? `&q=${encodeURIComponent(query.q)}` : ""}`;

  return (
    <div className="space-y-4">
      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 py-0.5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
        {ADMIN_JOB_TABS.map((tab) => (
          <Link
            key={tab}
            href={tabHref(tab)}
            aria-current={tab === query.tab ? "page" : undefined}
            className={pillClass}
          >
            {a.tabs[tab]} <span className="opacity-75">({counts[tab]})</span>
          </Link>
        ))}
      </div>

      <form action={`/${lang}/admin/jobs`} className="flex gap-2">
        <input type="hidden" name="tab" value={query.tab} />
        <input
          type="search"
          name="q"
          defaultValue={query.q}
          placeholder={a.searchJobs}
          aria-label={a.searchJobs}
          className={`${inputClass} min-w-0`}
        />
        <button type="submit" className={buttonClass.strong}>
          {a.search}
        </button>
      </form>

      {jobs.length === 0 ? (
        <EmptyState text={query.tab === "PENDING" && !query.q ? a.empty : a.noJobs} />
      ) : (
        <ul className="space-y-3">
          {jobs.map((job) => {
            const owner = job.company.owner;
            return (
              <li key={job.id} className={`${cardClass} ${cardPadding}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  {query.tab === "ACTIVE" ? (
                    <Link href={`/${lang}/jobs/${job.id}`} id={`job-${job.id}`} className={`${titleLinkClass} break-words text-title`}>
                      {job.title}
                    </Link>
                  ) : (
                    <h2 id={`job-${job.id}`} className="break-words text-title">{job.title}</h2>
                  )}
                  <Badge tone="info">{dict.jobType[job.employmentType]}</Badge>
                </div>
                <p className="mt-1 text-small text-muted">
                  {dict.categories[job.category.slug as keyof Dictionary["categories"]]} · {formatPlace(job.location, dict)} ·{" "}
                  {formatRelativeDate(job.createdAt, lang, now)}
                </p>
                <WorkTime job={job} lang={lang} dict={dict} className="mt-1 text-small font-semibold" />
                {query.tab === "PENDING" && job.employmentType === "ONE_DAY" && job.workStart && job.workStart <= now && (
                  <p className={`${noticeClass.warning} mt-3`}>{a.workStarted}</p>
                )}
                <p className="mt-1.5 text-body-strong">
                  <JobPay job={job} lang={lang} dict={dict} />
                </p>
                {query.tab === "PENDING" && <p className="mt-3 max-w-prose whitespace-pre-line break-words leading-relaxed">{job.description}</p>}
                {query.tab === "PENDING" && job.requirements && (
                  <div className="mt-3 max-w-prose">
                    <p className="text-label">{dict.job.requirements}</p>
                    <p className="whitespace-pre-line break-words leading-relaxed">{job.requirements}</p>
                  </div>
                )}
                {job.images.length > 0 && (
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {job.images.map((image) => (
                      <li key={image.id}>
                        <a href={imageUrl(image.id)} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-small border border-line">
                          {/* eslint-disable-next-line @next/next/no-img-element -- our own image route with long caching */}
                          <img src={imageUrl(image.id, "small")} alt="" loading="lazy" className="size-20 object-cover" />
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-3 text-small text-muted">
                  {a.postedBy}: {job.company.name}
                  {job.company.name !== owner.name && ` (${owner.name})`} · {job.contactPhone ?? owner.phone ?? owner.email}
                  {owner.blockedAt &&  <Badge tone="error">{a.blockedBadge}</Badge>}
                </p>
                <p className="text-small text-muted">
                  {a.contactOnJob}: {dict.postJob.contactMethods[job.contactMethod]}
                </p>
                {job.status === "REJECTED" && job.rejectReason && (
                  <p className="mt-2 text-small font-semibold text-error">{t(dict.myJobs.reason, { reason: job.rejectReason })}</p>
                )}

                {query.tab === "PENDING" && (
                  <ActionForm action={reviewJob} className="mt-4 space-y-4 border-t border-line pt-4">
                    <input type="hidden" name="lang" value={lang} />
                    <input type="hidden" name="id" value={job.id} />
                    <input type="hidden" name="version" value={job.updatedAt.toISOString()} />
                    <Field label={a.rejectReason} hint={a.rejectReasonHint}>
                      <input name="reason" maxLength={300} placeholder={a.rejectReasonPlaceholder} className={inputClass} />
                    </Field>
                    <div className="flex gap-2">
                      <button aria-describedby={`job-${job.id}`} name="decision" value="approve" className={`${buttonClass.primary} flex-1 sm:flex-none sm:px-8`}>
                        {a.approve}
                      </button>
                      <button aria-describedby={`job-${job.id}`} name="decision" value="reject" className={`${buttonClass.secondary} ${dangerHover} flex-1 sm:flex-none sm:px-8`}>
                        {a.reject}
                      </button>
                    </div>
                  </ActionForm>
                )}
                {(query.tab === "ACTIVE" || query.tab === "ARCHIVED") && (
                  <ActionForm action={closeJob} className="mt-3">
                    <input type="hidden" name="lang" value={lang} />
                    <input type="hidden" name="id" value={job.id} />
                    <button aria-describedby={`job-${job.id}`} className={`${buttonClass.small} ${dangerHover}`}>{a.close}</button>
                  </ActionForm>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {jobs.length >= 100 && <p className="text-small text-muted">{a.limitNote}</p>}
    </div>
  );
}
