import { ArrowLeft, Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { cache, Suspense, type ReactNode } from "react";
import { EmailNews } from "@/components/auth/EmailNews";
import { ApplyPanel } from "@/components/ApplyPanel";
import { Avatar } from "@/components/Avatar";
import { CategoryIcon, categoryName, categoryTint } from "@/components/CategoryIcon";
import { JobContact } from "@/components/JobContact";
import { JobGallery } from "@/components/JobGallery";
import { JobPay } from "@/components/JobPay";
import { SeenJob } from "@/components/jobs/SeenJob";
import { CompanyLocation } from "@/components/maps/CompanyLocation";
import { Report } from "@/components/Report";
import { RatingSummary } from "@/components/reviews/RatingSummary";
import { getSaved, SaveJob } from "@/components/SaveJob";
import { ShareJob } from "@/components/ShareJob";
import { StickyApply } from "@/components/StickyApply";
import { WithdrawApplication } from "@/components/WithdrawApplication";
import { buttonClass, cardClass, cardPadding, EmptyState, linkClass, noticeClass, titleLinkClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentResume, getMyApplication } from "@/lib/application-queries";
import { canWithdraw, resumeRequired } from "@/lib/applications";
import type { HireJob } from "@/lib/hires";
import { getCurrentUser } from "@/lib/auth/session";
import { formatPlace, formatRelativeDate, formatWorkDate, formatWorkTime, t } from "@/lib/format";
import { getActiveJob } from "@/lib/jobs";
import { pageAddress } from "@/lib/page-address";
import { getRatingSummary } from "@/lib/review-queries";

type Params = PageProps<"/[lang]/jobs/[id]">["params"];
type User = Awaited<ReturnType<typeof getCurrentUser>>;
type Job = NonNullable<Awaited<ReturnType<typeof getActiveJob>>>;

// The title and the page need the same job: asked for once per request. What it shows depends on who is looking
const getJob = cache(async (id: string) => getActiveJob(id, await getCurrentUser()));

export async function generateMetadata({ params }: PageProps<"/[lang]/jobs/[id]">): Promise<Metadata> {
  const dict = getDictionary(await getLocale());
  const job = await getJob((await params).id);
  if (!job) return { title: dict.errorPage.notFoundTitle, robots: { index: false } };
  return {
    title: `${job.title}, ${formatPlace(job.location, dict)}`,
    description: job.description.replace(/\s+/g, " ").slice(0, 160),
    alternates: await pageAddress(`/jobs/${job.id}`),
  };
}

export default async function JobPage({ params }: PageProps<"/[lang]/jobs/[id]">) {
  const lang = await getLocale();
  const dict = getDictionary(lang);

  return (
    <div className="relative lg:space-y-4 lg:pb-10">
      {/* On phones a round button on the category's color, on wide screens a line above it */}
      <Link
        href={`/${lang}/jobs`}
        className="absolute left-0 top-3 z-10 flex size-11.5 items-center justify-center rounded-full bg-background text-label focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent lg:static lg:inline-flex lg:size-auto lg:min-h-11 lg:gap-1.5 lg:rounded-small lg:bg-transparent lg:text-token-text-link lg:hover:underline"
      >
        <ArrowLeft className="size-5 lg:size-4.5" aria-hidden />
        <span className="sr-only lg:not-sr-only">{dict.job.back}</span>
      </Link>
      <Suspense fallback={<JobSkeleton label={dict.home.loading} />}>
        <JobDetail lang={lang} dict={dict} params={params} />
      </Suspense>
      <Suspense>
        <SeenJob params={params} />
      </Suspense>
    </div>
  );
}

const bandClass = "relative -mx-5 -mt-6 block h-37 overflow-hidden sm:-mx-8 lg:mx-0 lg:mt-0 lg:h-44 lg:rounded-sheet";
// The drawing runs out of the band. The four squares of "other" cut like that look like a picture that did not load
const bandIcon = {
  cut: "-bottom-9 left-1/2 size-44 -translate-x-1/2 opacity-90 [stroke-width:1.1] lg:-bottom-12 lg:left-auto lg:right-16 lg:size-56 lg:translate-x-0",
  whole: "left-1/2 top-1/2 size-16 -translate-x-1/2 -translate-y-1/2 opacity-90 [stroke-width:1.5] lg:size-20",
};

function JobSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="animate-pulse">
      <span className={`${bandClass} bg-surface-2`} />
      <span className="mt-6 block h-8 w-2/3 rounded-small bg-surface-2" />
      <span className="mt-3 block h-10 w-1/3 rounded-small bg-surface-2" />
      <span className="mt-6 block h-32 rounded-tile bg-surface-2" />
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-small text-muted">{label}</dt>
      <dd className="break-words font-semibold">{children}</dd>
    </div>
  );
}

/** Date, time, people and place of a one-day job; type and place of the others. */
function JobFacts({ job, lang, dict }: { job: Job; lang: Locale; dict: Dictionary }) {
  const start = job.employmentType === "ONE_DAY" ? job.workStart : null;
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3.5 rounded-tile bg-token-surface-subtle p-4.5 lg:grid-cols-4">
      {start ? (
        <>
          <Fact label={dict.job.date}>
            <time dateTime={start.toISOString()}>{formatWorkDate(start, lang)}</time>
          </Fact>
          <Fact label={dict.job.time}>
            {[formatWorkTime(start, lang), job.durationHours && t(dict.job.hours, { hours: job.durationHours })].filter(Boolean).join(" · ")}
          </Fact>
          <Fact label={dict.job.needed}>{t(dict.job.workersShort, { count: job.workersNeeded ?? 1 })}</Fact>
        </>
      ) : (
        <Fact label={dict.home.typeLabel}>{dict.jobType[job.employmentType]}</Fact>
      )}
      <Fact label={dict.job.place}>{formatPlace(job.location, dict)}</Fact>
    </dl>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-title">{title}</h2>
      {children}
    </section>
  );
}

async function JobDetail({ lang, dict, params }: { lang: Locale; dict: Dictionary; params: Params }) {
  const { id } = await params;
  const [job, user] = await Promise.all([getJob(id), getCurrentUser()]);
  if (!job) {
    return (
      <div className="pt-16 lg:pt-0">
        <EmptyState heading text={dict.job.notFound}>
          <Link href={`/${lang}/jobs`} className={buttonClass.secondary}>
            {dict.home.showAll}
          </Link>
        </EmptyState>
      </div>
    );
  }
  const category = dict.categories[job.category.slug as keyof Dictionary["categories"]];
  const contact = job.contact?.method === "SITE_ONLY" ? null : job.contact;
  const rating = await getRatingSummary(job.company.ownerId);
  // Once the work has started, only someone who applied has anything left to do here
  const application = job.started && user?.role === "SEEKER" ? await getMyApplication(job.id, user.id) : null;
  const canAct = !job.started || (application !== null && application.status !== "WITHDRAWN");
  const requirements = job.requirements?.split("\n").filter((line) => line.trim()) ?? [];

  return (
    <article className="pb-20 lg:pb-0">
      <div className={bandClass} style={categoryTint(job.category.slug)}>
        <CategoryIcon slug={job.category.slug} className={`absolute ${categoryName(job.category.slug) === "other" ? bandIcon.whole : bandIcon.cut}`} />
        {!job.started && <SaveJob job={job} saved={getSaved([job.id])} lang={lang} dict={dict} look="page" className="absolute right-5 top-3 sm:right-8 lg:right-4 lg:top-4" />}
        <ShareJob title={job.title} texts={dict.share} className={`absolute top-3 lg:top-4 ${job.started ? "right-5 sm:right-8 lg:right-4" : "right-19 sm:right-22 lg:right-18"}`} />
      </div>

      <div className="grid gap-8 pt-5 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-12 lg:pt-8">
        <div className="min-w-0 space-y-6 lg:space-y-8">
          <header>
            <p className="text-label" style={{ color: categoryTint(job.category.slug).color }}>
              {dict.jobType[job.employmentType]} · {category}
            </p>
            <h1 className="mt-1 break-words text-[1.8125rem] font-extrabold leading-[1.15] lg:text-display">{job.title}</h1>
            <p className={`mt-2 font-extrabold leading-tight tracking-tight ${job.salaryMin || job.salaryMax ? "text-[2.625rem]" : "text-heading"}`}>
              <JobPay job={job} lang={lang} dict={dict} unitClassName="ml-1 whitespace-nowrap text-lg font-medium tracking-normal text-muted" />
            </p>
            <p className="mt-1.5 text-small text-muted">
              <time dateTime={job.createdAt.toISOString()}>{formatRelativeDate(job.createdAt, lang)}</time>
            </p>
            {job.started && <p role="status" className={`${noticeClass.warning} mt-4`}>{dict.apply.errors.jobStarted}</p>}
          </header>

          <div className="space-y-4">
            <JobFacts job={job} lang={lang} dict={dict} />
            <CompanyLocation place={job.company} dict={dict} />
          </div>

          <Section title={dict.job.description}>
            <p className="max-w-prose whitespace-pre-line break-words leading-relaxed">{job.description}</p>
          </Section>

          {requirements.length > 0 && (
            <Section title={dict.job.requirements}>
              <ul className="max-w-prose space-y-2.5">
                {requirements.map((line, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden />
                    <span className="min-w-0 break-words">{line}</span>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <JobGallery images={job.images} title={job.title} label={dict.upload.gallery} />

          <Section title={dict.job.employer}>
            <div className="flex items-center gap-3.5">
              <Avatar name={job.company.name} imageId={job.company.owner.avatarId} size="md" />
              <div className="min-w-0">
                <Link href={`/${lang}/companies/${job.company.id}`} className={`${titleLinkClass} break-words text-body-strong`}>
                  {job.company.name}
                </Link>
                {/* Reviews are about the company's owner */}
                <p>
                  <RatingSummary summary={rating} dict={dict} />
                </p>
              </div>
            </div>
            {job.company.description && <p className="max-w-prose whitespace-pre-line break-words text-muted">{job.company.description}</p>}
          </Section>

          <Report viewerId={user?.id} ownerId={job.company.ownerId} targetType="JOB" targetId={job.id} subject={job.title} back={`/${lang}/jobs/${job.id}`} lang={lang} dict={dict} />
        </div>

        {canAct && (
          <aside className={`${cardClass} ${cardPadding} h-fit space-y-4 lg:sticky lg:top-24 ${user || contact ? "" : "max-lg:border-0 max-lg:p-0"}`}>
            {/* Applying needs an account; after logging in the user comes back to this job */}
            <Suspense>
              <ApplySection lang={lang} dict={dict} job={job} user={user} />
            </Suspense>
            {contact && (
              <div className={`border-line ${user ? "border-t pt-3" : "lg:border-t lg:pt-3"}`}>
                <JobContact contact={contact} dict={dict} />
              </div>
            )}
          </aside>
        )}
      </div>
    </article>
  );
}

/** The way to apply, for each kind of visitor. On phones the main step is also in a bar at the bottom of the screen. */
async function ApplySection({ lang, dict, job, user }: { lang: Locale; dict: Dictionary; job: Pick<Job, "id" | keyof HireJob>; user: User }) {
  const a = dict.apply;
  if (!user) {
    const login = `/${lang}/login?next=${encodeURIComponent(`/${lang}/jobs/${job.id}`)}`;
    return (
      <>
        <Link href={login} className={`${buttonClass.primary} hidden! w-full lg:flex!`}>
          {dict.auth.loginToApply}
        </Link>
        <StickyApply href={login} label={dict.auth.loginToApply} />
      </>
    );
  }
  if (user.role !== "SEEKER") return <p className="text-small text-muted">{a.employerNote}</p>;

  const [application, resume] = await Promise.all([getMyApplication(job.id, user.id), getCurrentResume(user.id)]);
  // Coming back to a job they applied to: show where it stands instead of the form
  const formatDate = (date: Date) => new Intl.DateTimeFormat(lang, { timeZone: "Asia/Baku", dateStyle: "medium" }).format(date);
  if (application && application.status !== "WITHDRAWN") {
    const rejected = application.status === "REJECTED";
    return (
      <>
        <div data-result className={`${rejected ? noticeClass.info : noticeClass.success} space-y-1`}>
          <p>{a.already}</p>
          <p className="font-medium">
            {t(a.appliedOn, { date: formatDate(application.createdAt) })} · <span className="font-bold">{dict.applications.seekerStatus[application.status]}</span>
          </p>
          <Link href={`/${lang}/my/applications`} className={rejected ? linkClass : `${linkClass} text-success!`}>
            {a.seeAll}
          </Link>
        </div>
        <EmailNews lang={lang} t={dict.account} />
        {canWithdraw({ status: application.status, answeredAt: application.updatedAt, job }, new Date()) && <WithdrawApplication lang={lang} dict={dict} id={application.id} />}
        <StickyApply href={`/${lang}/my/applications`} label={a.sentStatus} tone={rejected ? "neutral" : "success"} />
      </>
    );
  }
  return (
    <>
      {application && (
        <p role="status" className={noticeClass.info}>
          {t(a.withdrawn, { date: formatDate(application.updatedAt) })}
        </p>
      )}
      <ApplyPanel lang={lang} dict={dict} jobId={job.id} resumeFile={resume?.fileName ?? null} resumeRequired={resumeRequired(job.employmentType)} />
      <StickyApply href="#apply" label={a.submit} />
    </>
  );
}
