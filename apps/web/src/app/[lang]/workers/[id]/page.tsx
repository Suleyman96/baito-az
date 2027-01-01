import { Briefcase, CalendarCheck, MapPin, ShieldCheck, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { cache, Suspense, type ReactNode } from "react";
import { Avatar } from "@/components/Avatar";
import { JobGallery } from "@/components/JobGallery";
import { RatingSummary } from "@/components/reviews/RatingSummary";
import { Report } from "@/components/Report";
import { ReviewList } from "@/components/reviews/ReviewList";
import { PanelsSkeleton } from "@/components/Skeletons";
import { availabilityText, expectedPayText } from "@/components/workers/WorkerCard";
import { professionName, skillName } from "@/config/professions";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUser } from "@/lib/auth/session";
import { districtName, t, workerPlace } from "@/lib/format";
import { pageAddress } from "@/lib/page-address";
import { getRatingSummary, getReviewsAbout, getWorkerProfile } from "@/lib/review-queries";
import { SocialLinksList } from "@/components/SocialLinksList";
import { ContactWorker } from "@/components/offers/ContactWorker";
import { buttonClass, EmptyState, linkClass, noticeClass, pageClass } from "@/components/ui";
import { getOfferableJobs } from "@/lib/job-offer-queries";
import { presentLinks } from "@/lib/social-links";
import { getPublicWorkerProfile } from "@/lib/worker-directory";

// The title and the page need the same person: asked for once per request
const getWorker = cache(getWorkerProfile);

export async function generateMetadata({ params }: PageProps<"/[lang]/workers/[id]">): Promise<Metadata> {
  const dict = getDictionary(await getLocale());
  const worker = await getWorker((await params).id);
  if (!worker) return { title: dict.errorPage.notFoundTitle, robots: { index: false } };
  return { title: worker.name, alternates: await pageAddress(`/workers/${worker.id}`) };
}

/**
 * A job seeker's public page: name, photo, rating, reviews and, when they chose to show it, their work profile.
 * Contacts and CV are never shown here.
 */
export default async function WorkerPage({ params }: PageProps<"/[lang]/workers/[id]">) {
  const lang = await getLocale();
  const dict = getDictionary(lang);

  return (
    <Suspense fallback={<PanelsSkeleton label={dict.home.loading} />}>
      <Worker lang={lang} dict={dict} params={params} />
    </Suspense>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-title">{title}</h2>
      {children}
    </section>
  );
}

const chip = "rounded-small bg-token-surface-muted px-3 py-1.5 text-small font-bold";

async function Worker({ lang, dict, params }: { lang: Locale; dict: Dictionary; params: PageProps<"/[lang]/workers/[id]">["params"] }) {
  const { id } = await params;
  const [worker, viewer] = await Promise.all([getWorker(id), getCurrentUser()]);
  if (!worker) {
    return (
      <EmptyState heading text={dict.reviews.notFound}>
        <Link href={`/${lang}/workers`} className={buttonClass.secondary}>
          {dict.nav.workers}
        </Link>
      </EmptyState>
    );
  }
  const [summary, reviews, profile] = await Promise.all([getRatingSummary(worker.id), getReviewsAbout(worker.id), getPublicWorkerProfile(worker.id, viewer?.id ?? null)]);
  const r = dict.reviews;
  const w = dict.workers;
  const isOwner = viewer?.id === worker.id;
  // Hidden profiles cannot be contacted; nobody contacts themselves
  const canContact = !!profile && profile.visible && !isOwner;
  const back = `/${lang}/workers/${worker.id}`;
  const jobs = canContact && viewer?.role === "EMPLOYER" ? await getOfferableJobs(viewer.id) : [];

  return (
    <div className={pageClass}>
      {isOwner && (!profile || !profile.visible) && (
        <p className={`${noticeClass.info} flex flex-wrap items-center justify-between gap-x-4`}>
          {profile ? w.hiddenNote : w.noProfileYet}
          <Link href={`/${lang}/my/profile`} className={linkClass}>
            {w.fillProfile}
          </Link>
        </p>
      )}
      <section className="flex flex-col gap-5 sm:flex-row sm:items-start sm:gap-6">
        <Avatar name={worker.name} imageId={worker.avatarId} size="xl" />
        <div className="min-w-0 space-y-1.5">
          <p className="text-small text-muted">{r.workerTitle}</p>
          <h1 className="break-words text-heading lg:text-display">{worker.name}</h1>
          {profile && <p className="text-body-strong lg:text-lg">{professionName(profile.primaryProfession, lang)}</p>}
          <RatingSummary summary={summary} dict={dict} size="md" />
          <p className="text-small text-muted">
            {t(dict.applications.memberSince, { date: new Intl.DateTimeFormat(lang, { timeZone: "Asia/Baku", dateStyle: "medium" }).format(worker.createdAt) })}
            {profile && profile.completedJobs > 0 && ` · ${t(w.completedJobs, { count: profile.completedJobs })}`}
          </p>
          {profile && (
            <div className="pt-1">
              <SocialLinksList links={profile.social} dict={dict} />
            </div>
          )}
        </div>
        {canContact && (
          <div className="sm:ml-auto sm:self-start">
            <ContactWorker
              lang={lang}
              dict={dict}
              workerId={worker.id}
              workerName={worker.name}
              viewer={!viewer ? "guest" : viewer.role === "EMPLOYER" ? "employer" : "other"}
              jobs={jobs}
              loginHref={`/${lang}/login?next=${encodeURIComponent(back)}`}
              social={presentLinks(profile.social).length > 0 ? <SocialLinksList links={profile.social} dict={dict} /> : null}
            />
          </div>
        )}
      </section>

      {profile && (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-12">
          <div className="min-w-0 space-y-8">
            {profile.bio && (
              <Block title={w.about}>
                <p className="max-w-prose whitespace-pre-line break-words leading-relaxed">{profile.bio}</p>
              </Block>
            )}
            <Block title={w.professions}>
              <ul className="flex flex-wrap gap-2">
                {[profile.primaryProfession, ...profile.additionalProfessions].map((p, i) => (
                  <li key={p} className={i === 0 ? `${chip} bg-brand-soft! text-brand-strong` : chip}>
                    {professionName(p, lang)}
                  </li>
                ))}
              </ul>
              {profile.experienceYears !== null && <p className="text-sm text-muted">{t(w.experience, { years: profile.experienceYears })}</p>}
            </Block>
            {profile.skills.length > 0 && (
              <Block title={w.skills}>
                <ul className="flex flex-wrap gap-2">
                  {profile.skills.map((s) => (
                    <li key={s} className={chip}>
                      {skillName(s, lang)}
                    </li>
                  ))}
                </ul>
              </Block>
            )}
            {profile.workHistory && (
              <Block title={w.workHistory}>
                <p className="max-w-prose whitespace-pre-line break-words leading-relaxed">{profile.workHistory}</p>
              </Block>
            )}
            {profile.certificates && (
              <Block title={w.certificates}>
                <p className="max-w-prose whitespace-pre-line break-words leading-relaxed">{profile.certificates}</p>
              </Block>
            )}
            {profile.portfolio.length > 0 && (
              <Block title={w.portfolio}>
                <JobGallery images={profile.portfolio} title={worker.name} label={w.portfolio} />
              </Block>
            )}
          </div>

          <aside className="h-fit space-y-3.5 rounded-card bg-token-surface-subtle p-5 text-small sm:p-6">
            <h2 className="text-title">{w.preferences}</h2>
            <p className="flex items-start gap-2">
              <MapPin className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
              {workerPlace(profile, dict)}
            </p>
            {profile.preferredDistricts.length > 0 && (
              <p className="text-muted">
                {w.preferredDistricts}: {profile.preferredDistricts.map((d) => districtName(dict, d)).join(", ")}
              </p>
            )}
            {profile.maxCommuteKm !== null && <p className="text-muted">{t(w.commute, { km: profile.maxCommuteKm })}</p>}
            {profile.willingToRelocate && <p className="text-muted">{w.relocate}</p>}
            <p className="flex items-start gap-2">
              <Briefcase className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
              {profile.workTypes.map((type) => dict.jobType[type]).join(", ")} · {dict.workerProfile.workplaceOptions[profile.workplace]}
            </p>
            <p className="flex items-start gap-2">
              <CalendarCheck className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
              {availabilityText(profile, lang, dict)}
            </p>
            <p className="flex items-start gap-2 font-semibold">
              <Wallet className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
              {expectedPayText(profile, dict, lang)}
            </p>
            {profile.ageRange && (
              <p className="text-muted">
                {w.age}: {profile.ageRange}
              </p>
            )}
          </aside>
        </div>
      )}

      <p className="flex items-start gap-2 text-small text-muted">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
        {r.privacyNote}
      </p>
      <Report viewerId={viewer?.id} ownerId={worker.id} targetType="USER" targetId={worker.id} subject={worker.name} back={back} lang={lang} dict={dict} />
      <section className="space-y-3">
        <h2 className="text-title lg:text-heading">{r.title}</h2>
        <ReviewList lang={lang} dict={dict} empty={r.noReviews} report={{ viewerId: viewer?.id, back }} reviews={reviews.map((x) => ({ ...x, person: x.author }))} />
      </section>
    </div>
  );
}
