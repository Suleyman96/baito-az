import { WEEKDAYS, type WorkerCard } from "@baito/contracts";

import { fill, type Strings } from "@/i18n";
import { formatDate, formatMoney, toAzerbaijan } from "@/jobs/format-job";

/** "300 ₼ / ay", or "Razılaşma ilə" */
export const formatExpectedPay = ({ amount, period }: WorkerCard["expectedPay"], strings: Strings): string =>
  amount === null ? strings.format.payByAgreement : `${formatMoney(amount, strings)} / ${strings.payPeriod[period]}`;

/** "İndi hazırdır", or "5 yan tarixindən" */
export function formatStart(day: string | null, strings: Strings, now = Date.now()): string {
  const today = toAzerbaijan(now).toISOString().slice(0, 10);
  if (!day || day <= today) return strings.workers.availableNow;
  return fill(strings.workers.availableFrom, { date: formatDate(`${day}T00:00:00+04:00`, strings).short });
}

/** From Monday. The app's lists of weekdays start with Sunday */
export const formatDays = (days: WorkerCard["availableDays"], names: readonly string[]): string =>
  WEEKDAYS.flatMap((day, index) => (days.includes(day) ? [names[(index + 1) % 7]] : [])).join(", ");

/** "4,8", or null without reviews */
export const formatAverage = ({ average }: WorkerCard["rating"], strings: Strings): string | null =>
  average === null ? null : average.toFixed(1).replace(".", strings.format.decimalSeparator);

/** "2 il təcrübə · 3 tamamlanmış iş" */
export const formatRecord = ({ experienceYears, completedJobs }: Pick<WorkerCard, "experienceYears" | "completedJobs">, { workers }: Strings): string =>
  [
    experienceYears ? fill(workers.experience, { years: experienceYears }) : null,
    completedJobs ? fill(workers.completedJobs, { count: completedJobs }) : null,
  ]
    .filter(Boolean)
    .join(" · ");
