import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActionForm } from "@/components/forms/ActionForm";
import { PageHeader } from "@/components/PageHeader";
import { PanelsSkeleton } from "@/components/Skeletons";
import { Badge, buttonClass, cardClass, cardPadding, EmptyState, pillClass, titleLinkClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { requireAdminPage } from "@/lib/admin-guard";
import { t } from "@/lib/format";
import { handleReport } from "@/lib/report-actions";
import { listReports, REPORT_LIST_LIMIT } from "@/server/services/reports";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getDictionary(await getLocale()).admin.nav.reports };
}

export default async function AdminReportsPage({ searchParams }: PageProps<"/[lang]/admin/reports">) {
  const lang = await getLocale();
  const dict = getDictionary(lang);

  return (
    <div className="space-y-6">
      <PageHeader title={dict.admin.nav.reports} />
      <Suspense fallback={<PanelsSkeleton label={dict.home.loading} heading={false} />}>
        <AdminReports lang={lang} dict={dict} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

type Reports = Extract<Awaited<ReturnType<typeof listReports>>, { ok: true }>["data"]["reports"];

async function AdminReports({
  lang,
  dict,
  searchParams,
}: {
  lang: Locale;
  dict: Dictionary;
  searchParams: PageProps<"/[lang]/admin/reports">["searchParams"];
}) {
  const admin = await requireAdminPage();
  const handled = (await searchParams).tab === "HANDLED";
  const result = await listReports(admin, handled);
  if (!result.ok) return null;
  const { reports, openCount, handledCount } = result.data;
  const r = dict.admin.reports;
  const tabs = [
    { href: `/${lang}/admin/reports`, label: r.tabs.OPEN, count: openCount, current: !handled },
    { href: `/${lang}/admin/reports?tab=HANDLED`, label: r.tabs.HANDLED, count: handledCount, current: handled },
  ];

  return (
    <div className="space-y-4">
      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 py-0.5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
        {tabs.map((tab) => (
          <Link key={tab.href} href={tab.href} aria-current={tab.current ? "page" : undefined} className={pillClass}>
            {tab.label} <span className="opacity-75">({tab.count})</span>
          </Link>
        ))}
      </div>
      <p className="text-small text-muted">{r.hint}</p>

      {reports.length === 0 ? (
        <EmptyState text={handled ? r.emptyHandled : r.empty} />
      ) : (
        <ul className="space-y-3">
          {reports.map((report) => (
            <ReportCard key={report.id} report={report} lang={lang} dict={dict} />
          ))}
        </ul>
      )}
      {reports.length >= REPORT_LIST_LIMIT && <p className="text-small text-muted">{r.limitNote}</p>}
    </div>
  );
}

function ReportCard({ report, lang, dict }: { report: Reports[number]; lang: Locale; dict: Dictionary }) {
  const r = dict.admin.reports;
  const { job, responsible, reporter } = report;
  const date = new Intl.DateTimeFormat(lang, { timeZone: "Asia/Baku", dateStyle: "medium", timeStyle: "short" });
  const onSite = job && job.status === "ACTIVE" && job.expiresAt !== null && job.expiresAt > new Date() && !job.company.owner.blockedAt;

  return (
    <li className={`${cardClass} ${cardPadding}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="text-title">{r.reasons[report.reason]}</h2>
        <Badge tone="info">{r.targets[report.targetType]}</Badge>
      </div>
      <p className="mt-1 text-small text-muted">{date.format(report.createdAt)}</p>

      <div className="mt-3 space-y-1.5">
        {job && (
          <p className="break-words text-body-strong">
            {onSite ? (
              <Link href={`/${lang}/jobs/${job.id}`} className={titleLinkClass}>
                {job.title}
              </Link>
            ) : (
              job.title
            )}
          </p>
        )}
        {(report.text || report.rating) && (
          <blockquote className="max-w-prose whitespace-pre-line break-words border-l-2 border-line pl-3 leading-relaxed">
            {report.rating && <span className="font-bold">{report.rating}/5 </span>}
            {report.text}
          </blockquote>
        )}
        {responsible ? (
          <p className="flex flex-wrap items-center gap-x-1.5 break-words text-small">
            <span className="text-muted">{r.about}:</span>
            {responsible.deletedAt ? (
              <span className="font-bold">{responsible.name}</span>
            ) : (
              <Link href={`/${lang}/admin/users?q=${encodeURIComponent(responsible.name)}`} className={`${titleLinkClass} font-bold`}>
                {responsible.name}
              </Link>
            )}
            {responsible.blockedAt && <Badge tone="error">{dict.admin.blockedBadge}</Badge>}
          </p>
        ) : (
          <p className="text-small text-muted">{r.removed}</p>
        )}
      </div>

      {report.details && (
        <div className="mt-3">
          <p className="text-small text-muted">{r.details}</p>
          <p className="max-w-prose whitespace-pre-line break-words leading-relaxed">{report.details}</p>
        </div>
      )}
      {reporter && (
        <p className="mt-3 break-words text-small text-muted">
          {r.reportedBy}: {reporter.name}
        </p>
      )}

      {report.handledAt ? (
        <p className="mt-3 flex flex-wrap items-center gap-2 text-small text-muted">
          <Badge tone={report.status === "RESOLVED" ? "success" : "neutral"}>{r.status[report.status === "RESOLVED" ? "RESOLVED" : "DISMISSED"]}</Badge>
          {t(r.handledAt, { date: date.format(report.handledAt) })}
        </p>
      ) : (
        <ActionForm action={handleReport} className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
          <input type="hidden" name="lang" value={lang} />
          <input type="hidden" name="id" value={report.id} />
          <button name="decision" value="RESOLVED" className={buttonClass.small}>
            {r.resolve}
          </button>
          <button name="decision" value="DISMISSED" className={buttonClass.small}>
            {r.dismiss}
          </button>
        </ActionForm>
      )}
    </li>
  );
}
