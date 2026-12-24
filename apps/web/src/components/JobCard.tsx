import { MapPin } from "lucide-react";
import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { formatPlace, t } from "@/lib/format";
import { imageUrl } from "@/lib/images";
import type { searchJobs } from "@/lib/jobs";
import { CategoryIcon, categoryTint } from "./CategoryIcon";
import { JobPay } from "./JobPay";
import { SaveJob, type SavedJobs } from "./SaveJob";
import { Badge } from "./ui";

type Job = Awaited<ReturnType<typeof searchJobs>>["jobs"][number];
type JobProps = {
  job: Job;
  lang: Locale;
  dict: Dictionary;
  /** From getSaved(), not awaited */
  saved: SavedJobs;
  /** This list's own address, to come back to after logging in to save a job */
  next?: string;
};

// Posted within this time: shows a "New" badge
const NEW_FOR_MS = 48 * 60 * 60 * 1000;

/** When a one-day job starts, formatted in Azerbaijan time; null for other jobs. */
function workDay(job: Job, lang: Locale) {
  const start = job.employmentType === "ONE_DAY" ? job.workStart : null;
  if (!start) return null;
  const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(lang, { timeZone: "Asia/Baku", ...options }).format(start);
  return {
    iso: start.toISOString(),
    date: part({ day: "numeric", month: "short" }),
    // Only the number: Japanese adds 日, too wide for the tile
    day: part({ day: "numeric" }).replace(/\D/g, ""),
    month: part({ month: "short" }).replace(".", ""),
    time: part({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" }),
  };
}

/** Start time, length and number of people, as far as the job states them. */
function shiftDetails(job: Job, dict: Dictionary, time?: string) {
  return [
    time,
    job.durationHours && t(dict.job.hours, { hours: job.durationHours }),
    job.workersNeeded && job.workersNeeded > 1 && t(dict.job.workersShort, { count: job.workersNeeded }),
  ].filter(Boolean);
}

/** The job's photo filling its (positioned) parent. */
function Cover({ id }: { id: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- our own image route with long caching
  return <img src={imageUrl(id)} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />;
}

/** Upright card for a strip or grid of one-day jobs: category color and drawing (or photo) with the date on it, then pay and place. */
export function JobCard({ job, lang, dict, saved, next }: JobProps) {
  const day = workDay(job, lang);
  const cover = job.images[0]?.id;

  return (
    <div className="relative h-full">
      <Link
        href={`/${lang}/jobs/${job.id}`}
        className="group flex h-full flex-col overflow-hidden rounded-card border border-line bg-surface transition hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <span className="relative block h-24 shrink-0 overflow-hidden" style={categoryTint(job.category.slug)}>
          {cover ? <Cover id={cover} /> : <CategoryIcon slug={job.category.slug} className="absolute -bottom-3.5 right-14 size-26 opacity-90 [stroke-width:1.25]" />}
          {day && (
            <time dateTime={day.iso} className="absolute bottom-3 left-3 rounded-small bg-surface px-3 py-1.5 text-small font-bold text-token-text-accent">
              {day.date}
            </time>
          )}
        </span>
        <span className="flex flex-1 flex-col gap-0.5 px-3.5 pb-4 pt-3">
          <span className="break-words text-body-strong group-hover:text-brand">{job.title}</span>
          <span className="text-small text-muted">{[job.company.name, ...shiftDetails(job, dict, day?.time)].join(" · ")}</span>
          <span className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pt-2.5">
            <span className="text-title">
              <JobPay job={job} lang={lang} dict={dict} unitClassName="whitespace-nowrap text-small text-muted" />
            </span>
            <span className="flex min-w-0 items-center gap-1 text-small font-bold text-token-text-place">
              <MapPin className="size-4 shrink-0" aria-hidden />
              {formatPlace(job.location, dict)}
            </span>
          </span>
        </span>
      </Link>
      <SaveJob job={job} saved={saved} lang={lang} dict={dict} next={next} look="round" className="absolute right-2 top-2" />
    </div>
  );
}

/**
 * One line of a job list: a category-colored tile (the date of a one-day job, else its photo or the category's
 * drawing), then title, employer, place and pay. Pay sits under the title on phones and at the end of the row on
 * wider screens. `now`: marks recently posted jobs with a "New" badge. `closed`: no longer listed, so it has no page
 * to link to. `focusAfterUnsave`: see HeartButton.
 */
export function JobRow({ job, lang, dict, saved, next, now, closed = false, focusAfterUnsave }: JobProps & { now?: Date; closed?: boolean; focusAfterUnsave?: string }) {
  const day = workDay(job, lang);
  const cover = job.images[0]?.id;
  const isNew = now && now.getTime() - job.createdAt.getTime() < NEW_FOR_MS;

  const row = "-mx-3 grid grid-cols-[48px_auto_1fr] gap-x-3.5 gap-y-1 rounded-control px-3 py-4 sm:mx-0 sm:grid-cols-[60px_1fr_auto] sm:gap-x-4 sm:gap-y-0.5 sm:pr-15";
  const content = (
    <>
      <span
        className={`relative row-span-2 flex h-13.5 flex-col items-center justify-center overflow-hidden rounded-control sm:h-16 sm:self-center sm:rounded-tile ${closed ? "opacity-60 grayscale" : ""}`}
        style={categoryTint(job.category.slug)}
      >
        {day ? (
          <time dateTime={day.iso} className="flex flex-col items-center font-bold">
            <span className="text-title leading-none sm:text-2xl sm:leading-none">{day.day}</span>
            <span className="text-caption font-bold sm:text-[13px]">{day.month}</span>
          </time>
        ) : cover ? (
          <Cover id={cover} />
        ) : (
          <CategoryIcon slug={job.category.slug} className="size-6.5 sm:size-7.5" />
        )}
      </span>
      <span className="col-span-2 flex min-w-0 flex-col gap-0.5 pr-9 sm:col-span-1 sm:self-end sm:pr-0">
        <span className="break-words text-body-strong group-hover:text-brand">
          {job.title}
          {isNew && <span className="ml-2 inline-block rounded-full bg-accent-soft px-2 py-0.5 align-middle text-caption font-bold text-accent-ink">{dict.job.new}</span>}
          {closed && (
            <span className="ml-2 inline-block align-middle">
              <Badge>{dict.saved.closed}</Badge>
            </span>
          )}
        </span>
        <span className="text-small text-muted">
          {job.company.name} · {[dict.jobType[job.employmentType], ...shiftDetails(job, dict, day?.time)].join(", ")}
        </span>
      </span>
      <span className={`font-extrabold tracking-tight sm:row-span-2 sm:max-w-44 sm:self-center sm:text-right sm:tracking-tight ${job.salaryMin || job.salaryMax ? "sm:text-xl" : ""}`}>
        <JobPay job={job} lang={lang} dict={dict} unitClassName="whitespace-nowrap text-small tracking-normal text-muted sm:block" />
      </span>
      <span className="flex text-small font-bold leading-6 text-token-text-place -ml-2 before:mr-1.5 before:font-medium before:text-muted before:content-['·'] sm:col-start-2 sm:row-start-2 sm:ml-0 sm:block sm:self-start sm:leading-5 sm:before:hidden">
        {formatPlace(job.location, dict)}
      </span>
    </>
  );

  return (
    <div className="relative">
      {closed ? (
        <div className={row}>{content}</div>
      ) : (
        <Link
          href={`/${lang}/jobs/${job.id}`}
          className={`group ${row} transition hover:bg-token-surface-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent`}
        >
          {content}
        </Link>
      )}
      <SaveJob
        job={job}
        saved={saved}
        lang={lang}
        dict={dict}
        next={next}
        focusAfterUnsave={focusAfterUnsave}
        look="plain"
        className="absolute -right-2.5 top-2 sm:right-1.5 sm:top-1/2 sm:-translate-y-1/2"
      />
    </div>
  );
}

/** Job rows under each other, in two columns on wide screens unless `columns` is 1. */
export function JobList({ jobs, closed, columns = 2, ...row }: Omit<Parameters<typeof JobRow>[0], "job" | "closed"> & { jobs: Job[]; columns?: 1 | 2; /** Ids of the jobs that are no longer listed */ closed?: Set<string> }) {
  return (
    <ul className={columns === 2 ? "grid lg:grid-cols-2 lg:gap-x-7" : "grid"}>
      {jobs.map((job) => (
        <li key={job.id} className="min-w-0 border-b border-line">
          <JobRow {...row} job={job} closed={closed?.has(job.id)} />
        </li>
      ))}
    </ul>
  );
}
