import { Phone } from "lucide-react";
import type { Metadata } from "next";
import { cache, Suspense } from "react";
import { Avatar } from "@/components/Avatar";
import { BackLink } from "@/components/BackLink";
import { CompanyLocation } from "@/components/maps/CompanyLocation";
import { JobList } from "@/components/JobCard";
import { getSaved } from "@/components/SaveJob";
import { PanelsSkeleton } from "@/components/Skeletons";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { RatingSummary } from "@/components/reviews/RatingSummary";
import { Report } from "@/components/Report";
import { SocialLinksList } from "@/components/SocialLinksList";
import { ReviewList } from "@/components/reviews/ReviewList";
import { getCurrentUser } from "@/lib/auth/session";
import { getCompany } from "@/lib/companies";
import { pageAddress } from "@/lib/page-address";
import { getRatingSummary, getReviewsAbout } from "@/lib/review-queries";
import { buttonClass, EmptyState } from "@/components/ui";
import { formatPlace, t } from "@/lib/format";

// The title and the page need the same company: asked for once per request. What it shows depends on who is looking
const getCompanyOnce = cache(async (id: string) => getCompany(id, await getCurrentUser()));

export async function generateMetadata({ params }: PageProps<"/[lang]/companies/[id]">): Promise<Metadata> {
  const dict = getDictionary(await getLocale());
  const company = await getCompanyOnce((await params).id);
  if (!company) return { title: dict.errorPage.notFoundTitle, robots: { index: false } };
  return { title: company.name, alternates: await pageAddress(`/companies/${company.id}`) };
}

export default async function CompanyPage({ params }: PageProps<"/[lang]/companies/[id]">) {
  const lang = await getLocale();
  const dict = getDictionary(lang);

  return (
    <div className="space-y-4 lg:pb-10">
      <BackLink href={`/${lang}/companies`} label={dict.companies.back} />
      <Suspense fallback={<PanelsSkeleton label={dict.home.loading} />}>
        <Company lang={lang} dict={dict} params={params} />
      </Suspense>
    </div>
  );
}

async function Company({ lang, dict, params }: { lang: Locale; dict: Dictionary; params: PageProps<"/[lang]/companies/[id]">["params"] }) {
  const { id } = await params;
  const company = await getCompanyOnce(id);
  if (!company) {
    return <EmptyState heading text={dict.companies.notFound} />;
  }
  const [viewer, summary, reviews] = await Promise.all([getCurrentUser(), getRatingSummary(company.owner.id), getReviewsAbout(company.owner.id)]);
  const back = `/${lang}/companies/${company.id}`;
  const now = new Date();
  const places = [...new Set(company.jobs.map((job) => formatPlace(job.location, dict)))];

  return (
    <div className="space-y-10">
      <section className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-12">
        <div className="min-w-0 space-y-6">
          <div className="flex items-start gap-4 sm:gap-6">
            <Avatar name={company.name} imageId={company.owner.avatarId} size="lg" />
            <div className="min-w-0 space-y-1.5">
              <h1 className="break-words text-heading lg:text-display">{company.name}</h1>
              {/* Reviews are about the employer (the company's owner) */}
              <RatingSummary summary={summary} dict={dict} />
              <p className="text-small font-bold text-muted">{t(dict.companies.jobCount, { count: company.jobs.length })}</p>
            </div>
          </div>
          <div className="space-y-2">
            <h2 className="text-title">{dict.companies.about}</h2>
            <p className="max-w-prose whitespace-pre-line break-words leading-relaxed">
              {company.description ?? <span className="text-muted">{dict.companies.noDescription}</span>}
            </p>
          </div>
          <SocialLinksList links={company.owner} dict={dict} />
          <Report viewerId={viewer?.id} ownerId={company.owner.id} targetType="USER" targetId={company.owner.id} subject={company.name} back={back} lang={lang} dict={dict} />
        </div>

        {(places.length > 0 || company.address || company.latitude !== null || company.phone) && (
          <div className="h-fit space-y-4 rounded-card bg-token-surface-subtle p-5 sm:p-6">
            {(places.length > 0 || company.address || company.latitude !== null) && (
              <div className="space-y-2">
                <h2 className="text-title">{dict.job.place}</h2>
                {/* The towns and villages of its jobs; a street address and a map only when they are public */}
                {places.length > 0 && <p className="font-bold text-token-text-place">{places.join("; ")}</p>}
                <CompanyLocation place={company} dict={dict} />
              </div>
            )}
            {company.phone && (
              <a href={`tel:${company.phone.replace(/\s/g, "")}`} className={`${buttonClass.secondary} bg-background! w-full`}>
                <Phone className="size-4.5" aria-hidden />
                {company.phone}
              </a>
            )}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-title lg:text-heading">{dict.companies.openJobs}</h2>
        {company.jobs.length === 0 ? (
          <EmptyState heading text={dict.companies.noJobs} />
        ) : (
          <JobList jobs={company.jobs} lang={lang} dict={dict} now={now} saved={getSaved(company.jobs.map((job) => job.id))} next={back} />
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-title lg:text-heading">{dict.reviews.title}</h2>
        <ReviewList lang={lang} dict={dict} empty={dict.reviews.noReviews} report={{ viewerId: viewer?.id, back }} reviews={reviews.map((x) => ({ ...x, person: x.author }))} />
      </section>
    </div>
  );
}
