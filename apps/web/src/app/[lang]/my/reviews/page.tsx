import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Avatar } from "@/components/Avatar";
import { PageHeader } from "@/components/PageHeader";
import { RatingSummary } from "@/components/reviews/RatingSummary";
import { ReviewForm } from "@/components/reviews/ReviewForm";
import { ReviewList } from "@/components/reviews/ReviewList";
import { PanelsSkeleton } from "@/components/Skeletons";
import { cardClass, cardPadding, EmptyState, pageClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUser } from "@/lib/auth/session";
import { t } from "@/lib/format";
import { getPendingReviews, getRatingSummary, getReviewsAbout, getReviewsBy } from "@/lib/review-queries";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getDictionary(await getLocale()).reviews.title };
}

export default async function ReviewsPage() {
  const lang = await getLocale();
  const dict = getDictionary(lang);

  return (
    <div className={pageClass}>
      <PageHeader title={dict.reviews.title} subtitle={dict.reviews.subtitle} />
      <Suspense fallback={<PanelsSkeleton label={dict.home.loading} heading={false} />}>
        <Reviews lang={lang} dict={dict} />
      </Suspense>
    </div>
  );
}

const heading = "text-title lg:text-heading";

async function Reviews({ lang, dict }: { lang: Locale; dict: Dictionary }) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${lang}/login?next=${encodeURIComponent(`/${lang}/my/reviews`)}`);
  const r = dict.reviews;
  const [pending, written, received, summary] = await Promise.all([
    getPendingReviews(user.id),
    getReviewsBy(user.id),
    getReviewsAbout(user.id),
    getRatingSummary(user.id),
  ]);

  return (
    <>
      <section className="space-y-3">
        <h2 className={heading}>{r.pendingTitle}</h2>
        {pending.length === 0 ? (
          <EmptyState text={r.pendingEmpty} />
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {pending.map(({ job, subject }) => {
              const name = subject.role === "EMPLOYER" && subject.company ? subject.company.name : subject.name;
              return (
                <li key={`${job.id}-${subject.id}`} className={`${cardClass} ${cardPadding} space-y-4`}>
                  <div className="flex items-center gap-3">
                    <Avatar name={name} imageId={subject.avatarId} size="md" />
                    <div className="min-w-0">
                      <p className="break-words text-body-strong">{name}</p>
                      <p className="text-small text-muted">{t(r.forJob, { title: job.title })}</p>
                    </div>
                  </div>
                  <ReviewForm lang={lang} dict={dict} jobId={job.id} subjectId={subject.id} />
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={heading}>{r.receivedTitle}</h2>
          <RatingSummary summary={summary} dict={dict} />
        </div>
        <ReviewList lang={lang} dict={dict} empty={r.noReviews} report={{ viewerId: user.id, back: `/${lang}/my/reviews` }} reviews={received.map((x) => ({ ...x, person: x.author }))} />
      </section>

      <section className="space-y-3">
        <h2 className={heading}>{r.writtenTitle}</h2>
        <ReviewList lang={lang} dict={dict} empty={r.writtenEmpty} reviews={written.map((x) => ({ ...x, person: x.subject }))} />
      </section>
    </>
  );
}
