import "server-only";
import { legal } from "@/config/legal";
import { defaultLocale } from "@/i18n/config";
import { getPendingCount } from "@/lib/admin";
import { db } from "@/lib/db";
import { mailer } from "@/lib/mailer";
import { appUrl, buildAdminEmail } from "@/lib/notification-email";
import { describeError } from "@/server/log";
import { checkLimits, clearLimit } from "@/server/services/rate-limit";

/** All admins get the same email at once, so there is one count for the whole site */
const EVERYONE = "all";

/**
 * Tells the admins that jobs or reports wait for them, at most once an hour: the free email plan is shared with the
 * messages to users. What arrives within that hour is in the next email or the daily one (the archive run). It has
 * numbers only, nothing about who wrote what. Errors are logged, never thrown.
 */
export async function notifyAdmins() {
  if (!mailer.configured) return;
  try {
    const [jobs, reports] = await Promise.all([getPendingCount(), db.report.count({ where: { status: "OPEN" } })]);
    if (jobs + reports === 0 || (await checkLimits([["adminEmail", EVERYONE]], "tooManyRequests"))) return;
    const admins = await db.user.findMany({ where: { role: "ADMIN", email: { not: null }, blockedAt: null, deletedAt: null }, select: { email: true } });
    const addresses = admins.length > 0 ? admins.map(({ email }) => email!) : [legal.operator.email];
    const sent = await Promise.allSettled(addresses.map((to) => mailer.send(buildAdminEmail({ to, jobs, reports, link: `${appUrl()}/${defaultLocale}/admin` }))));
    const failed = sent.filter((result) => result.status === "rejected");
    for (const { reason } of failed) console.error("Could not email an admin", describeError(reason));
    // Nobody knows yet, so the next job or report tries again
    if (failed.length === sent.length) await clearLimit("adminEmail", EVERYONE);
  } catch (e) {
    console.error("Could not tell the admins what waits for them", describeError(e));
  }
}
