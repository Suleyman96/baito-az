import { CalendarCheck, MapPin, Phone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { Avatar } from "@/components/Avatar";
import { CompleteJob } from "@/components/CompleteJob";
import { HiringNav } from "@/components/HiringNav";
import { JobContact } from "@/components/JobContact";
import { JobPay, WorkTime } from "@/components/JobPay";
import { MessageLink } from "@/components/messages/MessageLink";
import { PageHeader } from "@/components/PageHeader";
import { Pagination } from "@/components/Pagination";
import { PanelsSkeleton } from "@/components/Skeletons";
import { Badge, buttonClass, cardClass, cardPadding, EmptyState, linkClass, noticeClass, pageClass, pillClass, titleLinkClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUser } from "@/lib/auth/session";
import { districtName, formatPlace, t } from "@/lib/format";
import { listGeneralAgreements, listWork, type WorkItem } from "@/server/services/hires";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getDictionary(await getLocale()).work.title };
}

type SearchParams = PageProps<"/[lang]/my/work">["searchParams"];
type Texts = { lang: Locale; dict: Dictionary };

export default async function WorkPage({ searchParams }: PageProps<"/[lang]/my/work">) {
  const lang = await getLocale();
  const dict = getDictionary(lang);

  return (
    <Suspense fallback={<PanelsSkeleton label={dict.home.loading} />}>
      <Work lang={lang} dict={dict} searchParams={searchParams} />
    </Suspense>
  );
}

const date = (lang: Locale, d: Date) => new Intl.DateTimeFormat(lang, { timeZone: "Asia/Baku", dateStyle: "medium" }).format(d);

/** A job seeker's jobs, or the workers an employer hired: what is ahead or going on, and what is over */
async function Work({ lang, dict, searchParams }: Texts & { searchParams: SearchParams }) {
  const user = await getCurrentUser();
  const path = `/${lang}/my/work`;
  if (!user) redirect(`/${lang}/login?next=${encodeURIComponent(path)}`);
  const { id, role } = user;
  if (role === "ADMIN") redirect(`/${lang}/admin`);

  const params = await searchParams;
  const past = params.view === "past";
  const page = Math.max(1, Math.floor(Number(params.page)) || 1);
  const [work, agreements] = await Promise.all([listWork({ id, role }, { past, page }), past ? [] : listGeneralAgreements({ id, role })]);
  const w = dict.work;
  const employer = role === "EMPLOYER";
  const texts = employer ? w.employer : w.seeker;

  return (
    <div className={`${pageClass} mx-auto max-w-3xl`}>
      <PageHeader title={employer ? dict.nav.tabHiring : texts.title} subtitle={texts.subtitle} />
      {employer ? (
        <HiringNav lang={lang} dict={dict} userId={id} current={past ? "past" : "current"} />
      ) : (
        <nav aria-label={w.views} className="flex flex-wrap gap-2">
          <Link href={path} aria-current={past ? undefined : "page"} className={pillClass}>
            {t(texts.current, { count: work.currentCount })}
          </Link>
          <Link href={`${path}?view=past`} aria-current={past ? "page" : undefined} className={pillClass}>
            {t(texts.past, { count: work.pastCount })}
          </Link>
        </nav>
      )}
      {work.items.length === 0 ? (
        <EmptyState text={past ? texts.emptyPast : texts.emptyCurrent}>
          {!past && (
            <Link href={employer ? `/${lang}/my/applications` : `/${lang}/jobs`} className={buttonClass.primary}>
              {employer ? w.seeApplications : dict.applications.browse}
            </Link>
          )}
        </EmptyState>
      ) : (
        <ul className="space-y-4">
          {work.items.map((item) => (
            <li key={item.key} className={`${cardClass} ${cardPadding} space-y-4`}>
              {employer ? <HiredWorkers lang={lang} dict={dict} item={item} past={past} /> : <OwnWork lang={lang} dict={dict} item={item} past={past} />}
            </li>
          ))}
        </ul>
      )}
      <Pagination dict={dict} page={work.page} pageCount={work.pageCount} href={(n) => `${path}?view=past&page=${n}`} />
      {agreements.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-title">{w.agreements}</h2>
          <p className="text-small text-muted">{employer ? w.agreementsNoteEmployer : w.agreementsNoteSeeker}</p>
          <ul className={`${cardClass} divide-y divide-line`}>
            {agreements.map(({ id, personId, name, avatarId, agreedAt }) => (
              <li key={id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 sm:px-6">
                <Avatar name={name} imageId={avatarId} size="md" />
                <div className="min-w-0 flex-1 basis-40">
                  <p className="break-words text-body-strong">{name}</p>
                  <p className="text-small text-muted">{t(w.agreedOn, { date: date(lang, agreedAt) })}</p>
                </div>
                {personId && <MessageLink lang={lang} dict={dict} to={personId} name={name} />}
                <OfferLink lang={lang} dict={dict} name={name} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** The job itself: its name, when and where. `children`: what comes under the name; `more`: further lines */
function JobSummary({ lang, dict, item, past, more, children }: Texts & { item: WorkItem; past: boolean; more?: ReactNode; children: ReactNode }) {
  const { place } = item;
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-52">
          <h2 className="break-words text-title">
            {item.hasPage ? (
              <Link href={`/${lang}/jobs/${item.id}`} className={titleLinkClass}>
                {item.title}
              </Link>
            ) : (
              item.title
            )}
          </h2>
          {children}
        </div>
        {past && (item.completed || item.ended) && <Badge tone={item.completed ? "success" : "neutral"}>{item.completed ? dict.applications.jobCompleted : dict.work.ended}</Badge>}
      </div>
      <div className="space-y-1.5 text-small">
        <WorkTime job={{ workStart: item.workStart, durationHours: item.durationHours, workersNeeded: null }} lang={lang} dict={dict} />
        <Line icon={MapPin}>{t(dict.applications.workPlace, { place: place.name ? formatPlace(place, dict) : districtName(dict, place.district.slug) })}</Line>
        {more}
      </div>
    </>
  );
}

function Line({ icon: Icon, children }: { icon: typeof MapPin; children: ReactNode }) {
  return (
    <p className="flex items-start gap-1.5">
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span className="min-w-0 break-words">{children}</span>
    </p>
  );
}

function OfferLink({ lang, dict, name }: Texts & { /** For screen readers, in a list */ name: string }) {
  return (
    <Link href={`/${lang}/my/offers`} className={linkClass}>
      {dict.work.openOffer}
      <span className="sr-only">: {name}</span>
    </Link>
  );
}

function ReviewLink({ lang, dict, name }: Texts & { name: string }) {
  return (
    <Link href={`/${lang}/my/reviews`} className={linkClass}>
      {dict.applications.writeReview}
      <span className="sr-only">: {name}</span>
    </Link>
  );
}

function OwnWork({ lang, dict, item, past }: Texts & { item: WorkItem; past: boolean }) {
  const [hire] = item.hires;
  const { company } = item;
  const { contact, address } = hire;
  return (
    <>
      <JobSummary
        lang={lang}
        dict={dict}
        item={item}
        past={past}
        more={
          <>
            {address && <Line icon={MapPin}>{t(dict.applications.workAddress, { address })}</Line>}
            <Line icon={CalendarCheck}>{t(dict.work.hiredOn, { date: date(lang, hire.hiredAt) })}</Line>
            {contact?.method === "SITE_ONLY" && !past && <p>{dict.applications.employerWillContact}</p>}
          </>
        }
      >
        <p className="text-small text-muted">
          {company.hasPage ? (
            <Link href={`/${lang}/companies/${company.id}`} className={titleLinkClass}>
              {company.name}
            </Link>
          ) : (
            company.name
          )}{" "}
          · <JobPay job={item.pay} lang={lang} dict={dict} />
        </p>
      </JobSummary>
      {contact && contact.method !== "SITE_ONLY" && (
        <div className="max-w-xs">
          <JobContact contact={contact} dict={dict} />
        </div>
      )}
      {company.hasPage && <MessageLink lang={lang} dict={dict} to={company.ownerId} name={company.name} />}
      {hire.source === "offer" && <OfferLink lang={lang} dict={dict} name={item.title} />}
      {hire.canReview && <ReviewLink lang={lang} dict={dict} name={item.title} />}
      {hire.reviewsFrom && <p className="text-small text-muted">{t(dict.work.reviewsFrom, { date: date(lang, hire.reviewsFrom) })}</p>}
    </>
  );
}

function HiredWorkers({ lang, dict, item, past }: Texts & { item: WorkItem; past: boolean }) {
  const w = dict.work;
  return (
    <>
      <JobSummary lang={lang} dict={dict} item={item} past={past}>
        <p className="text-small text-muted">{t(w.workerCount, { count: item.hires.length })}</p>
      </JobSummary>
      <ul className="divide-y divide-line border-t border-line">
        {item.hires.map(({ id, source, hiredAt, worker, canReview, reviewsFrom }) => {
          if (!worker) return null;
          return (
            <li key={id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
              <Avatar name={worker.name} imageId={worker.avatarId} size="md" />
              <div className="min-w-0 flex-1 basis-40">
                {worker.hasPage ? (
                  <Link href={`/${lang}/workers/${worker.id}`} className={`${titleLinkClass} break-words text-body-strong`}>
                    {worker.name}
                  </Link>
                ) : (
                  <p className="break-words text-body-strong">{worker.name}</p>
                )}
                <p className="text-small text-muted">{t(w.hiredOn, { date: date(lang, hiredAt) })}</p>
                {reviewsFrom && <p className="text-small text-muted">{t(w.reviewsFrom, { date: date(lang, reviewsFrom) })}</p>}
              </div>
              <div className="flex flex-wrap items-center gap-x-5">
                {worker.phone && (
                  <a href={`tel:${worker.phone}`} className={linkClass}>
                    <Phone className="size-4.5" aria-hidden />
                    {worker.phone}
                  </a>
                )}
                {worker.hasPage && <MessageLink lang={lang} dict={dict} to={worker.id} name={worker.name} />}
                {canReview && <ReviewLink lang={lang} dict={dict} name={worker.name} />}
                {source === "application" ? (
                  <Link href={`/${lang}/my/applications/${id}`} className={linkClass}>
                    {w.openApplication}
                    <span className="sr-only">: {worker.name}</span>
                  </Link>
                ) : (
                  <OfferLink lang={lang} dict={dict} name={worker.name} />
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {item.canComplete && (
        <>
          {/* Only accepted applications count as completed jobs on the worker's profile */}
          {item.ended && item.hires.some(({ source }) => source === "application") && <p className={noticeClass.info}>{w.completeReminder}</p>}
          <CompleteJob lang={lang} dict={dict} id={item.id} jobTitle={item.title} unanswered={item.unanswered} />
        </>
      )}
    </>
  );
}
