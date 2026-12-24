"use client";

import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { formatPlace, formatWorkDate, t } from "@/lib/format";
import { parseAmount } from "@/lib/validation-rules";
import { CategoryIcon, categoryTint } from "./CategoryIcon";
import { JobPay } from "./JobPay";

export type Preview = {
  type: "FULL_TIME" | "PART_TIME" | "ONE_DAY";
  title: string;
  category?: string;
  place?: string;
  salaryMin: number | null;
  salaryMax: number | null;
  payPeriod: "MONTH" | "DAY" | "HOUR" | "JOB";
  date?: Date;
  time: string;
  hours: string;
  workers: string;
};

/** What the form holds now, valid or not. */
export function readPreview(form: HTMLFormElement, categories: { id: number; slug: string }[], dict: Dictionary): Preview {
  const data = new FormData(form);
  const text = (name: string) => String(data.get(name) ?? "").trim();
  const type = text("employmentType") as Preview["type"];
  const oneDay = type === "ONE_DAY";
  const village = (form.elements.namedItem("locationId") as HTMLSelectElement | null)?.selectedOptions[0];
  const date = oneDay && text("workDate") ? new Date(`${text("workDate")}T00:00:00+04:00`) : undefined;
  const amount = (name: string) => parseAmount(text(name)) || null;
  return {
    type,
    title: text("title"),
    category: categories.find((c) => String(c.id) === text("categoryId"))?.slug,
    place: village?.value ? formatPlace({ name: village.text, district: { slug: text("district") } }, dict) : undefined,
    salaryMin: amount(oneDay ? "payAmount" : "salaryMin"),
    salaryMax: oneDay ? null : amount("salaryMax"),
    payPeriod: text(oneDay ? "payPeriod" : "salaryPeriod") as Preview["payPeriod"],
    date: date && !Number.isNaN(date.getTime()) ? date : undefined,
    time: oneDay ? text("startTime") : "",
    hours: oneDay ? text("durationHours") : "",
    workers: oneDay ? text("workersNeeded") : "",
  };
}

/** The job as it will look in the list, with the facts of a one-day job. */
export function JobPreview({ job, employer, lang, dict }: { job: Preview; employer: string; lang: Locale; dict: Dictionary }) {
  const part = (options: Intl.DateTimeFormatOptions) => job.date && new Intl.DateTimeFormat(lang, { timeZone: "Asia/Baku", ...options }).format(job.date);
  const facts = [
    [dict.job.date, job.date && formatWorkDate(job.date, lang)],
    [dict.job.time, [job.time, job.hours && t(dict.job.hours, { hours: job.hours })].filter(Boolean).join(" · ")],
    [dict.job.needed, job.workers && t(dict.job.workersShort, { count: job.workers })],
  ].filter(([, value]) => value);

  return (
    <section aria-labelledby="job-preview" className="space-y-3">
      <h2 id="job-preview" className="text-title">
        {dict.postJob.previewTitle}
      </h2>
      <div className="flex gap-3.5 rounded-card border border-line bg-surface p-4">
        <span className="flex size-13 shrink-0 flex-col items-center justify-center rounded-control font-bold" style={categoryTint(job.category ?? "other")}>
          {job.date ? (
            <>
              <span className="text-title leading-none">{part({ day: "numeric" })!.replace(/\D/g, "")}</span>
              <span className="text-caption font-bold">{part({ month: "short" })!.replace(".", "")}</span>
            </>
          ) : (
            <CategoryIcon slug={job.category ?? "other"} className="size-6.5" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className={`break-words text-body-strong ${job.title ? "" : "text-muted"}`}>{job.title || dict.postJob.titleLabel}</p>
          <p className="break-words text-small text-muted">
            {employer} · {dict.jobType[job.type]}
          </p>
          <p className="mt-1 font-extrabold tracking-tight">
            <JobPay job={job} lang={lang} dict={dict} unitClassName="text-small font-medium tracking-normal text-muted" />
          </p>
          {job.place && <p className="text-small font-bold text-token-text-place">{job.place}</p>}
        </div>
      </div>
      {facts.length > 0 && (
        <dl className="grid grid-cols-2 gap-x-3 gap-y-3.5 rounded-card bg-token-surface-subtle px-4.5 py-4">
          {facts.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-small text-muted">{label}</dt>
              <dd className="mt-0.5 text-label">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
