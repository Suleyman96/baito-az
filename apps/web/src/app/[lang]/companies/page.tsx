import { ArrowRight, MapPin } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Avatar } from "@/components/Avatar";
import { PageHeader } from "@/components/PageHeader";
import { CardGridSkeleton } from "@/components/Skeletons";
import { EmptyState, pageClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { RatingSummary } from "@/components/reviews/RatingSummary";
import { getCompaniesWithJobs } from "@/lib/companies";
import { pageAddress } from "@/lib/page-address";
import { getRatingSummaries } from "@/lib/review-queries";
import { districtName, t } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  const { title, subtitle } = getDictionary(await getLocale()).companies;
  return { title, description: subtitle, alternates: await pageAddress("/companies") };
}

export default async function CompaniesPage() {
  const lang = await getLocale();
  const dict = getDictionary(lang);

  return (
    <div className={pageClass}>
      <PageHeader title={dict.companies.title} subtitle={dict.companies.subtitle} />
      <Suspense fallback={<CardGridSkeleton label={dict.home.loading} />}>
        <CompanyList lang={lang} dict={dict} />
      </Suspense>
    </div>
  );
}

async function CompanyList({ lang, dict }: { lang: Locale; dict: Dictionary }) {
  const companies = await getCompaniesWithJobs();
  const ratings = await getRatingSummaries(companies.map((c) => c.owner.id));
  if (companies.length === 0) {
    return <EmptyState text={dict.companies.empty} />;
  }

  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
      {companies.map((c) => (
        <li key={c.id}>
          <Link
            href={`/${lang}/companies/${c.id}`}
            className="group flex h-full flex-col gap-3 rounded-card border border-line bg-surface p-5 transition hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <span className="flex items-center gap-3">
              <Avatar name={c.name} imageId={c.owner.avatarId} />
              <span className="min-w-0">
                <span className="block truncate text-body-strong group-hover:text-brand">{c.name}</span>
                <span className="text-small font-bold text-muted">{t(dict.companies.jobCount, { count: c.jobCount })}</span>
                <span className="block">
                  <RatingSummary summary={ratings.get(c.owner.id) ?? { average: null, count: 0 }} dict={dict} />
                </span>
              </span>
            </span>
            {c.description && <span className="line-clamp-2 text-small text-muted">{c.description}</span>}
            <span className="mt-auto flex items-center justify-between gap-2 border-t border-line pt-3 text-small">
              <span className="flex items-center gap-1.5 font-bold text-token-text-place">
                <MapPin className="size-4 shrink-0" aria-hidden />
                {c.districts.map((d) => districtName(dict, d)).join(", ")}
              </span>
              <ArrowRight className="size-4 text-brand" aria-hidden />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
