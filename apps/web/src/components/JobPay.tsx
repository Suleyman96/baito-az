import { CalendarDays } from "lucide-react";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { formatMoney, formatSalary, formatWorkStart, t } from "@/lib/format";

type PayFields = { salaryMin: number | null; salaryMax: number | null; payPeriod: "MONTH" | "DAY" | "HOUR" | "JOB" };

/** "400–600 ₼ / ay", "40 ₼ / iş", "3,50 ₼ / saat" or "Razılaşma yolu ilə". */
export function JobPay({ job, lang, dict, unitClassName = "text-muted" }: { job: PayFields; lang: Locale; dict: Pick<Dictionary, "job">; unitClassName?: string }) {
  // A single non-monthly amount (one-day pay, or an hourly rate without a range) is exact, not a "from" lower bound
  const single = job.payPeriod !== "MONTH" && job.salaryMin && !job.salaryMax;
  const amount = single ? formatMoney(job.salaryMin!, lang) : formatSalary(job.salaryMin, job.salaryMax, dict.job, lang);
  if (!job.salaryMin && !job.salaryMax) return amount;
  return (
    <>
      <span className="whitespace-nowrap">{amount}</span>
      <span className={unitClassName}> {dict.job.per[job.payPeriod]}</span>
    </>
  );
}

type WorkFields = { workStart: Date | null; durationHours: number | null; workersNeeded: number | null };

/** "Çər, 15 oktyabr, 10:00 · 5 saat · 2 nəfər lazımdır" for one-day jobs. */
export function WorkTime({ job, lang, dict, className = "" }: { job: WorkFields; lang: Locale; dict: Dictionary; className?: string }) {
  if (!job.workStart) return null;
  const parts = [formatWorkStart(job.workStart, lang)];
  if (job.durationHours) parts.push(t(dict.job.hours, { hours: job.durationHours }));
  if (job.workersNeeded && job.workersNeeded > 1) parts.push(t(dict.job.workers, { count: job.workersNeeded }));
  return (
    <p className={`flex items-start gap-1.5 ${className}`}>
      <CalendarDays className="mt-0.5 size-4 shrink-0" aria-hidden />
      <time dateTime={job.workStart.toISOString()}>{parts.join(" · ")}</time>
    </p>
  );
}
