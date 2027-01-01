import "server-only";
import type { JobAlert } from "@baito/contracts";
import { isDistrict } from "@/config/site";
import { Prisma } from "@/generated/prisma/client";
import { defaultLocale } from "@/i18n/config";
import { db } from "@/lib/db";
import { mailer } from "@/lib/mailer";
import { notificationKey } from "@/lib/notification-key";
import { appUrl, buildNewJobsEmail, deliver } from "@/lib/notification-email";
import { visible } from "./job-search";
import { fail, failForm, ok, type Result, type Viewer } from "./result";

// Job seekers ask to hear about new jobs of a district and a category. The site tells them at once, an email once a day

export const MAX_ALERTS = 5;
/** Emails in one daily run: the free mail plan has 100 a day for everything the site sends */
const EMAILS_PER_RUN = 40;
/** A missed run is made up for; older jobs are no news */
const EMAIL_WITHIN = 2 * 24 * 60 * 60 * 1000;
/** Jobs named in one email; it links to the rest */
const JOBS_PER_EMAIL = 10;

type Person = Pick<Viewer, "id" | "role">;

const alertSelect = { id: true, district: { select: { slug: true } }, category: { select: { slug: true } } } as const satisfies Prisma.JobAlertSelect;
type AlertRow = Prisma.JobAlertGetPayload<{ select: typeof alertSelect }>;

export const listAlerts = ({ id }: Pick<Viewer, "id">) =>
  db.jobAlert.findMany({ where: { userId: id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: alertSelect });

export const toApiAlert = ({ id, district, category }: AlertRow): JobAlert => ({ id, district: district?.slug ?? null, category: category?.slug ?? null });

/** An empty value means any. The same alert twice gives the first one, with added: false. */
export async function addAlert(
  viewer: Person,
  { district, category }: { district: string; category: string },
): Promise<Result<{ alert: AlertRow; added: boolean }, "seekersOnly" | "invalid" | "tooManyAlerts">> {
  if (viewer.role !== "SEEKER") return failForm("FORBIDDEN", "seekersOnly");
  const [d, c] = await Promise.all([
    isDistrict(district) ? db.district.findUnique({ where: { slug: district }, select: { id: true } }) : null,
    category ? db.category.findUnique({ where: { slug: category }, select: { id: true } }) : null,
  ]);
  if (district && !d) return fail("VALIDATION", { district: "invalid" });
  if (category && !c) return fail("VALIDATION", { category: "invalid" });
  const alert = { userId: viewer.id, districtId: d?.id ?? null, categoryId: c?.id ?? null };
  return db.$transaction(async (tx) => {
    // One at a time, so a double click cannot get past the two checks
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${viewer.id} FOR UPDATE`;
    const earlier = await tx.jobAlert.findFirst({ where: alert, select: alertSelect });
    if (earlier) return ok({ alert: earlier, added: false });
    if ((await tx.jobAlert.count({ where: { userId: viewer.id } })) >= MAX_ALERTS) return failForm("CONFLICT", "tooManyAlerts");
    return ok({ alert: await tx.jobAlert.create({ data: alert, select: alertSelect }), added: true });
  });
}

export const removeAlert = ({ id }: Pick<Viewer, "id">, alertId: string) => db.jobAlert.deleteMany({ where: { id: alertId, userId: id } });

/** The job was just published: a notification for everyone with an alert for it, once per job. The caller then pushes NEW_JOB. */
export async function tellAlerts(tx: Prisma.TransactionClient, jobId: string) {
  const job = await tx.job.findUniqueOrThrow({ where: { id: jobId }, select: { categoryId: true, location: { select: { districtId: true } } } });
  const people = await tx.jobAlert.findMany({
    where: {
      AND: [{ OR: [{ districtId: null }, { districtId: job.location.districtId }] }, { OR: [{ categoryId: null }, { categoryId: job.categoryId }] }],
      user: { role: "SEEKER", blockedAt: null, deletedAt: null },
    },
    distinct: ["userId"],
    select: { userId: true },
  });
  await tx.notification.createMany({ data: people.map(({ userId }) => ({ type: "NEW_JOB" as const, sendKey: notificationKey.newJob(jobId, userId), jobId, userId })), skipDuplicates: true });
}

/**
 * The daily email about the new jobs a person has not looked at yet, one for all of them. Those who have waited
 * longest come first. Safe to run twice at once: each notification is claimed before its email is sent.
 */
export async function sendAlertEmails(now = new Date()) {
  const open = { type: "NEW_JOB", emailStatus: "PENDING", readAt: null, createdAt: { gt: new Date(now.getTime() - EMAIL_WITHIN) }, job: visible(now) } satisfies Prisma.NotificationWhereInput;
  if (!mailer.configured) return 0;
  const waiting = await db.notification.findMany({
    where: { ...open, user: { email: { not: null }, blockedAt: null, deletedAt: null } },
    orderBy: { createdAt: "asc" },
    distinct: ["userId"],
    take: EMAILS_PER_RUN,
    select: { user: { select: { id: true, email: true } } },
  });
  let sent = 0;
  for (const { user } of waiting) {
    const claimed = await db.notification.updateManyAndReturn({ where: { ...open, userId: user.id }, data: { emailStatus: "SENT", emailedAt: now }, select: { id: true } });
    if (claimed.length === 0 || !user.email) continue;
    const ids = claimed.map(({ id }) => id);
    const rows = await db.notification.findMany({ where: { id: { in: ids } }, orderBy: { createdAt: "desc" }, select: { job: { select: { id: true, title: true } } } });
    const jobs = rows.flatMap(({ job }) => (job ? [{ title: job.title, link: `${appUrl()}/${defaultLocale}/jobs/${job.id}` }] : []));
    const email = buildNewJobsEmail({
      to: user.email,
      jobs: jobs.slice(0, JOBS_PER_EMAIL),
      more: jobs.length - Math.min(jobs.length, JOBS_PER_EMAIL),
      listLink: `${appUrl()}/${defaultLocale}/my/notifications`,
      alertsLink: `${appUrl()}/${defaultLocale}/my/alerts`,
      lang: defaultLocale,
      idempotencyKey: `new-jobs/${ids.sort()[0]}`,
    });
    const result = await deliver("PENDING", email, mailer);
    if (result?.emailStatus === "SENT") sent++;
    else if (result) {
      console.error("Could not send the email about new jobs:", result.emailError);
      await db.notification.updateMany({ where: { id: { in: ids } }, data: { ...result, emailedAt: null } });
    }
  }
  return sent;
}
