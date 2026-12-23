import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/PageHeader";
import { PanelsSkeleton } from "@/components/Skeletons";
import { cardClass, noticeClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { getAdminStats } from "@/lib/admin";
import { requireAdminPage } from "@/lib/admin-guard";
import { t } from "@/lib/format";
import { getOpenReportCount } from "@/server/services/reports";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getDictionary(await getLocale()).admin.nav.overview };
}

export default async function AdminOverviewPage() {
  const lang = await getLocale();
  const dict = getDictionary(lang);

  return (
    <div className="space-y-6">
      <PageHeader title={dict.admin.nav.overview} />
      <Suspense fallback={<PanelsSkeleton label={dict.home.loading} heading={false} />}>
        <Overview lang={lang} dict={dict} />
      </Suspense>
    </div>
  );
}

function Stat({ label, value, children, href }: { label: string; value: number; children?: React.ReactNode; href?: string }) {
  const body = (
    <>
      <p className="text-small text-muted">{label}</p>
      <p className="mt-1 text-heading lg:text-display">{value}</p>
      {children && <div className="mt-1 text-small text-muted">{children}</div>}
    </>
  );
  const box = `${cardClass} block p-5`;
  return href ? (
    <Link href={href} className={`${box} transition hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent`}>
      {body}
    </Link>
  ) : (
    <div className={box}>{body}</div>
  );
}

async function Overview({ lang, dict }: { lang: Locale; dict: Dictionary }) {
  await requireAdminPage();
  const [s, openReports] = await Promise.all([getAdminStats(), getOpenReportCount()]);
  const o = dict.admin.overview;

  return (
    <div className="space-y-4">
      {s.pending > 0 && (
        <Link
          href={`/${lang}/admin/jobs`}
          className={`${noticeClass.warning} flex min-h-13 items-center justify-between gap-3 hover:underline`}
        >
          <span>
            {o.pending}: {s.pending}
          </span>
          <span>{o.review} →</span>
        </Link>
      )}
      {openReports > 0 && (
        <Link
          href={`/${lang}/admin/reports`}
          className={`${noticeClass.warning} flex min-h-13 items-center justify-between gap-3 hover:underline`}
        >
          <span>
            {o.openReports}: {openReports}
          </span>
          <span>{o.toReports} →</span>
        </Link>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={o.pending} value={s.pending} href={`/${lang}/admin/jobs?tab=PENDING`} />
        <Stat label={o.active} value={s.active} href={`/${lang}/admin/jobs?tab=ACTIVE`} />
        <Stat label={o.oneDaySoon} value={s.oneDaySoon} href={`/${lang}/jobs?type=ONE_DAY`} />
        <Stat label={o.newUsers} value={s.newSeekers + s.newEmployers} href={`/${lang}/admin/users`}>
          {t(o.newSeekers, { count: s.newSeekers })} · {t(o.newEmployers, { count: s.newEmployers })}
        </Stat>
      </div>
      <p className="text-small text-muted">
        {o.totalUsers}: {s.totalUsers}
        {s.blocked > 0 && ` · ${t(o.blockedUsers, { count: s.blocked })}`}
      </p>
    </div>
  );
}
