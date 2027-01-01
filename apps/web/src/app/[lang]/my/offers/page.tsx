import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { EmailNews } from "@/components/auth/EmailNews";
import { Avatar } from "@/components/Avatar";
import { CancelOffer } from "@/components/offers/CancelOffer";
import { OfferReplyForm } from "@/components/offers/OfferReplyForm";
import { NewBadge } from "@/components/NewBadge";
import { MessageLink } from "@/components/messages/MessageLink";
import { PageHeader } from "@/components/PageHeader";
import { Report } from "@/components/Report";
import { RefreshOnce } from "@/components/RefreshOnce";
import { PanelsSkeleton } from "@/components/Skeletons";
import { Badge, buttonClass, EmptyState, pageClass, type BadgeTone, titleLinkClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUser } from "@/lib/auth/session";
import { t } from "@/lib/format";
import { canCancelOffer } from "@/lib/hires";
import { getReceivedOffers, getSentOffers, markOffersSeen } from "@/lib/job-offer-queries";
import type { OfferStatusValue } from "@/lib/job-offers";
import { isNew } from "@/lib/seen";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getDictionary(await getLocale()).offers.titleSeeker };
}

export default async function OffersPage() {
  const lang = await getLocale();
  const dict = getDictionary(lang);

  return (
    <Suspense fallback={<PanelsSkeleton label={dict.home.loading} />}>
      <Offers lang={lang} dict={dict} />
    </Suspense>
  );
}

async function Offers({ lang, dict }: { lang: Locale; dict: Dictionary }) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${lang}/login?next=${encodeURIComponent(`/${lang}/my/offers`)}`);
  if (user.role === "SEEKER") return <ReceivedOffers lang={lang} dict={dict} userId={user.id} />;
  if (user.role === "EMPLOYER") return <SentOffers lang={lang} dict={dict} userId={user.id} />;
  redirect(`/${lang}/admin`);
}

const date = (lang: Locale, d: Date) => new Intl.DateTimeFormat(lang, { timeZone: "Asia/Baku", dateStyle: "medium" }).format(d);
const STATUS_TONE: Record<OfferStatusValue, BadgeTone> = { PENDING: "info", ACCEPTED: "success", DECLINED: "neutral", CANCELLED: "neutral" };

function StatusBadge({ status, dict }: { status: OfferStatusValue; dict: Dictionary }) {
  return <Badge result tone={STATUS_TONE[status]}>{dict.offers.status[status]}</Badge>;
}

/** The job named in an offer: linked while it is open */
function JobLine({ lang, dict, job }: { lang: Locale; dict: Dictionary; job: { id: string; title: string; status: string } | null }) {
  if (!job) return <span>{dict.offers.generalOffer}</span>;
  const label = t(dict.offers.about, { title: job.title });
  return job.status === "ACTIVE" ? (
    <Link href={`/${lang}/jobs/${job.id}`} className="font-bold text-token-text-link hover:underline">
      {label}
    </Link>
  ) : (
    <span>{label}</span>
  );
}

async function ReceivedOffers({ lang, dict, userId }: { lang: Locale; dict: Dictionary; userId: string }) {
  const o = dict.offers;
  const offers = await getReceivedOffers(userId);
  // The offers were read before this, so new ones still say so (isNew also after RefreshOnce)
  const seenNow = await markOffersSeen(userId, "SEEKER");
  const now = new Date();

  return (
    <div className={pageClass}>
      {seenNow > 0 && <RefreshOnce />}
      <PageHeader title={o.titleSeeker} subtitle={o.subtitleSeeker} />
      <EmailNews lang={lang} t={dict.account} />
      {offers.length === 0 ? (
        <EmptyState text={o.emptySeeker}>
          <Link href={`/${lang}/my/profile`} className={buttonClass.primary}>
            {o.fillProfile}
          </Link>
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {offers.map((offer) => {
            const company = offer.employer.company;
            const newOffer = isNew(offer.seenAt);
            return (
              <li key={offer.id} className={`space-y-4 rounded-card border bg-surface p-4 sm:p-6 ${newOffer ? "border-accent" : "border-line"}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={company?.name ?? offer.employer.name} imageId={offer.employer.avatarId} size="md" />
                    <div className="min-w-0">
                      {company ? (
                        <Link href={`/${lang}/companies/${company.id}`} className={`${titleLinkClass} break-words text-body-strong`}>
                          {company.name}
                        </Link>
                      ) : (
                        <p className="break-words text-body-strong">{offer.employer.name}</p>
                      )}
                      <p className="text-small text-muted">
                        <JobLine lang={lang} dict={dict} job={offer.job} /> · {date(lang, offer.createdAt)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {newOffer && <NewBadge dict={dict} />}
                    <StatusBadge status={offer.status} dict={dict} />
                  </div>
                </div>
                <p className="max-w-prose whitespace-pre-line break-words leading-relaxed">{offer.message}</p>
                {offer.status === "PENDING" ? (
                  <OfferReplyForm lang={lang} dict={dict} offerId={offer.id} />
                ) : (
                  offer.reply && (
                    <p className="rounded-control bg-token-surface-subtle px-4 py-3 text-small">
                      <span className="font-semibold">{o.yourReply}:</span> <span className="whitespace-pre-line">{offer.reply}</span>
                    </p>
                  )
                )}
                {offer.status === "ACCEPTED" && <MessageLink lang={lang} dict={dict} to={offer.employer.id} name={company?.name ?? offer.employer.name} />}
                {canCancelOffer(offer, now) && <CancelOffer lang={lang} dict={dict} id={offer.id} name={company?.name ?? offer.employer.name} />}
                <Report viewerId={userId} ownerId={offer.employer.id} targetType="OFFER" targetId={offer.id} subject={company?.name ?? offer.employer.name} back={`/${lang}/my/offers`} lang={lang} dict={dict} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

async function SentOffers({ lang, dict, userId }: { lang: Locale; dict: Dictionary; userId: string }) {
  const o = dict.offers;
  const offers = await getSentOffers(userId);
  const seenNow = await markOffersSeen(userId, "EMPLOYER");
  const now = new Date();

  return (
    <div className={pageClass}>
      {seenNow > 0 && <RefreshOnce />}
      <PageHeader title={o.titleEmployer} subtitle={o.subtitleEmployer} />
      <EmailNews lang={lang} t={dict.account} />
      {offers.length === 0 ? (
        <EmptyState text={o.emptyEmployer}>
          <Link href={`/${lang}/workers`} className={buttonClass.primary}>
            {o.browseWorkers}
          </Link>
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {offers.map((offer) => {
            const newReply = offer.respondedAt && isNew(offer.replySeenAt);
            return (
              <li key={offer.id} className={`space-y-4 rounded-card border bg-surface p-4 sm:p-6 ${newReply ? "border-accent" : "border-line"}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={offer.worker.name} imageId={offer.worker.avatarId} size="md" />
                    <div className="min-w-0">
                      <Link href={`/${lang}/workers/${offer.worker.id}`} className={`${titleLinkClass} break-words text-body-strong`}>
                        {offer.worker.name}
                      </Link>
                      <p className="text-small text-muted">
                        <JobLine lang={lang} dict={dict} job={offer.job} /> · {date(lang, offer.createdAt)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {newReply && <NewBadge dict={dict} />}
                    <StatusBadge status={offer.status} dict={dict} />
                  </div>
                </div>
                <p className="max-w-prose whitespace-pre-line break-words leading-relaxed text-muted">{offer.message}</p>
                {offer.status === "ACCEPTED" && <MessageLink lang={lang} dict={dict} to={offer.worker.id} name={offer.worker.name} />}
                {canCancelOffer(offer, now) && <CancelOffer lang={lang} dict={dict} id={offer.id} name={offer.worker.name} />}
                {offer.reply && (
                  <div className="space-y-1">
                    <p className="rounded-control bg-token-surface-subtle px-4 py-3 text-small">
                      <span className="font-semibold">{o.theirReply}:</span> <span className="whitespace-pre-line">{offer.reply}</span>
                    </p>
                    <Report viewerId={userId} ownerId={offer.worker.id} targetType="OFFER" targetId={offer.id} subject={`${o.theirReply}, ${offer.worker.name}`} back={`/${lang}/my/offers`} lang={lang} dict={dict} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
