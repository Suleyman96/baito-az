"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { Suspense, use, useState, type ReactNode, type Ref } from "react";
import { CategoryIcon, categoryTint } from "@/components/CategoryIcon";
import { HeartButton } from "@/components/HeartButton";
import { JobPay } from "@/components/JobPay";
import type { AllSaved } from "@/components/SaveJob";
import { buttonClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import { t } from "@/lib/format";
import { distanceText, payFields, placeText, type ListedJob, type MapTexts } from "@/lib/map/jobs";

export type RowContext = { lang: Locale; texts: MapTexts; saved: Promise<AllSaved>; /** The page to come back to after logging in to save a job */ next: string };

/** Rows as in JobList, from the jobs of the API. `step`: how many at first and with each "show more". `onPoint`: which job is pointed at or has the focus. */
export function MapJobRows({ jobs, step = Infinity, onPoint, more, ...context }: RowContext & { jobs: ListedJob[]; step?: number; onPoint?: (id: string | null) => void; /** Below the last row */ more?: ReactNode }) {
  const [count, setCount] = useState(step);
  return (
    <>
      <ul className="grid">
        {jobs.slice(0, count).map((job) => (
          <li
            key={job.id}
            className="min-w-0 border-b border-line"
            onMouseEnter={() => onPoint?.(job.id)}
            onMouseLeave={() => onPoint?.(null)}
            onFocus={() => onPoint?.(job.id)}
            onBlur={() => onPoint?.(null)}
          >
            <MapJobRow job={job} {...context} />
          </li>
        ))}
      </ul>
      {count < jobs.length ? (
        <button type="button" onClick={() => setCount(count + step)} className={`${buttonClass.secondary} mt-4 w-full`}>
          {context.texts.map.more}
        </button>
      ) : (
        more
      )}
    </>
  );
}

function MapJobRow({ job, lang, texts, saved, next }: RowContext & { job: ListedJob }) {
  const distance = distanceText(job, texts, lang);
  return (
    <div className="relative">
      <Link
        href={`/${lang}/jobs/${job.id}`}
        className="group -mx-3 grid grid-cols-[48px_1fr] gap-x-3.5 rounded-control px-3 py-4 transition hover:bg-token-surface-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent sm:mx-0 sm:grid-cols-[60px_1fr_auto] sm:gap-x-4 sm:pr-15"
      >
        <span className="flex h-13.5 items-center justify-center rounded-control sm:h-16 sm:self-center sm:rounded-tile" style={categoryTint(job.category)}>
          <CategoryIcon slug={job.category} className="size-6.5 sm:size-7.5" />
        </span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="break-words pr-9 text-body-strong group-hover:text-brand sm:pr-0">{job.title}</span>
          <span className="break-words text-small text-muted">
            {job.company.name} · {texts.jobType[job.employmentType]}
          </span>
          <span className="text-small font-bold text-token-text-place">{[placeText(job, texts), distance].filter(Boolean).join(" · ")}</span>
          <span className="font-extrabold tracking-tight sm:hidden">
            <JobPay job={payFields(job.pay)} lang={lang} dict={texts} unitClassName="whitespace-nowrap text-small tracking-normal text-muted" />
          </span>
        </span>
        <span className="hidden max-w-44 self-center text-right text-xl font-extrabold tracking-tight sm:block">
          <JobPay job={payFields(job.pay)} lang={lang} dict={texts} unitClassName="block whitespace-nowrap text-small tracking-normal text-muted" />
        </span>
      </Link>
      <Suspense fallback={<Heart job={job} lang={lang} texts={texts} next={next} saved={false} guest={false} />}>
        <LoadedHeart job={job} lang={lang} texts={texts} next={next} saved={saved} />
      </Suspense>
    </div>
  );
}

type HeartProps = Omit<RowContext, "saved"> & { job: ListedJob };

function LoadedHeart({ saved, ...heart }: HeartProps & Pick<RowContext, "saved">) {
  const { guest, ids } = use(saved);
  return <Heart {...heart} guest={guest} saved={ids.includes(heart.job.id)} />;
}

function Heart({ job, lang, texts, next, saved, guest }: HeartProps & { saved: boolean; guest: boolean }) {
  const { save, unsave, failed } = texts.saved;
  return (
    <HeartButton
      jobId={job.id}
      lang={lang}
      saved={saved}
      guest={guest}
      next={next}
      texts={{ save: t(save, { title: job.title }), unsave: t(unsave, { title: job.title }), unavailable: texts.unavailableJob, failed }}
      className="absolute -right-2.5 top-2 size-11 sm:right-1.5 sm:top-1/2 sm:-translate-y-1/2"
      iconClassName="size-5.5"
    />
  );
}

/** Over the bottom of the map, above the line that names its source: the job of the chosen pin, or the jobs that share one place. */
export function ChosenJobs({ ref, jobs, lang, texts, onClose }: { ref: Ref<HTMLElement>; jobs: ListedJob[]; lang: Locale; texts: MapTexts; onClose: () => void }) {
  const [job, ...others] = jobs;
  const m = texts.map;
  return (
    <section
      ref={ref}
      tabIndex={-1}
      aria-labelledby="chosen-jobs"
      onKeyDown={(e) => e.key === "Escape" && onClose()}
      className="absolute inset-x-3 bottom-7 z-10 scroll-mb-24 lg:scroll-mb-8 max-h-[70%] overflow-y-auto rounded-card bg-surface p-3 pr-13 shadow-[0_8px_28px_rgba(11,27,51,0.25)] outline-none focus-visible:outline-2 focus-visible:outline-accent lg:inset-x-4 lg:p-4 lg:pr-14"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label={m.close}
        className="absolute right-1.5 top-1.5 flex size-11 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
      >
        <X className="size-5" aria-hidden />
      </button>
      {others.length === 0 ? (
        <ChosenJob job={job} lang={lang} texts={texts} />
      ) : (
        <>
          <h2 id="chosen-jobs" className="text-body-strong">
            {t(m.samePlace, { count: jobs.length })}
          </h2>
          <ul className="mt-1">
            {jobs.map((each) => (
              <li key={each.id} className="border-t border-line first:border-t-0">
                <Link href={`/${lang}/jobs/${each.id}`} className="group flex min-h-11 flex-wrap items-baseline justify-between gap-x-3 rounded-small py-2.5 focus-visible:outline-2 focus-visible:outline-accent">
                  <span className="min-w-0 break-words font-bold group-hover:text-brand">{each.title}</span>
                  <span className="text-small font-bold">
                    <JobPay job={payFields(each.pay)} lang={lang} dict={texts} unitClassName="font-normal text-muted" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {jobs.some(({ position }) => position?.approximate) && <p className="mt-2 text-small text-muted">{m.approximateNote}</p>}
        </>
      )}
    </section>
  );
}

function ChosenJob({ job, lang, texts }: { job: ListedJob; lang: Locale; texts: MapTexts }) {
  const way = [job.company.name, placeText(job, texts), distanceText(job, texts, lang)].filter(Boolean).join(" · ");
  return (
    <div className="flex gap-3">
      <span className="flex w-16 shrink-0 items-center justify-center rounded-control" style={categoryTint(job.category)}>
        <CategoryIcon slug={job.category} className="size-7.5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-small font-bold" style={{ color: categoryTint(job.category).color }}>
          {texts.jobType[job.employmentType]}
        </p>
        <h2 id="chosen-jobs" className="break-words text-body-strong">
          {job.title}
        </h2>
        <p className="break-words text-small text-muted">{way}</p>
        {job.position?.approximate && <p className="text-small text-token-text-place">{texts.map.approximateNote}</p>}
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
          <span className="text-title">
            <JobPay job={payFields(job.pay)} lang={lang} dict={texts} unitClassName="text-small text-muted" />
          </span>
          <Link href={`/${lang}/jobs/${job.id}`} className={`${buttonClass.primary} min-h-11! px-4! text-label`}>
            {texts.map.openJob}
          </Link>
        </div>
      </div>
    </div>
  );
}
