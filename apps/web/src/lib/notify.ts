import "server-only";
import { defaultLocale } from "@/i18n/config";
import { db } from "@/lib/db";
import { mailer } from "@/lib/mailer";
import { notificationKey } from "@/lib/notification-key";
import { appUrl, buildApplicationEmail, buildWithdrawalEmail, deliver } from "@/lib/notification-email";
import { describeError } from "@/server/log";
import { sendPush } from "@/server/services/push";

const forEmail = {
  status: true, createdAt: true, updatedAt: true,
  user: { select: { name: true } },
  job: { select: { title: true, company: { select: { owner: { select: { id: true, email: true } } } } } },
} as const;

// Accounts have no language of their own, so every email is in the site's main one
const EMAIL_LANG = defaultLocale;
const linkTo = (applicationId: string) => `${appUrl()}/${EMAIL_LANG}/my/applications/${applicationId}`;

/**
 * Notifies the employer about a saved application: one notification row per application
 * (a retry finds the existing one), then a push message and an email attempt. Errors are logged, never thrown.
 */
export async function notifyNewApplication(applicationId: string) {
  try {
    const application = await db.application.findUniqueOrThrow({
      where: { id: applicationId },
      select: forEmail,
    });
    // Withdrawn in this very moment: notifyWithdrawal tells the employer
    if (application.status === "WITHDRAWN") return;
    const employer = application.job.company.owner;
    const notification = await db.notification.upsert({
      where: { sendKey: notificationKey.newApplication(applicationId) },
      create: { type: "NEW_APPLICATION", sendKey: notificationKey.newApplication(applicationId), applicationId, userId: employer.id },
      update: {},
    });
    await sendPush({ sendKey: notification.sendKey });

    const email = employer.email
      ? buildApplicationEmail({
          to: employer.email,
          applicantName: application.user.name,
          jobTitle: application.job.title,
          appliedAt: application.createdAt,
          link: linkTo(applicationId),
        })
      : null;
    const result = await deliver(notification.emailStatus, email, mailer);
    if (result) await db.notification.update({ where: { id: notification.id }, data: result });
  } catch (e) {
    console.error("Could not record the notification for application", applicationId, describeError(e));
  }
}

/** Notifies the employer that the job seeker took back their application, in the same way. */
export async function notifyWithdrawal(applicationId: string) {
  try {
    const application = await db.application.findUniqueOrThrow({ where: { id: applicationId }, select: forEmail });
    // Applied again in this very moment: notifyNewApplication tells the employer
    if (application.status !== "WITHDRAWN") return;
    const employer = application.job.company.owner;
    const sendKey = notificationKey.applicationWithdrawn(applicationId);
    const notification = await db.notification.upsert({
      where: { sendKey },
      create: { type: "APPLICATION_WITHDRAWN", sendKey, applicationId, userId: employer.id },
      update: {},
    });
    await sendPush({ sendKey: notification.sendKey });

    const email = employer.email
      ? buildWithdrawalEmail({
          to: employer.email,
          applicantName: application.user.name,
          jobTitle: application.job.title,
          withdrawnAt: application.updatedAt,
          link: linkTo(applicationId),
          lang: EMAIL_LANG,
        })
      : null;
    const result = await deliver(notification.emailStatus, email, mailer);
    if (result) await db.notification.update({ where: { id: notification.id }, data: result });
  } catch (e) {
    console.error("Could not record the notification for the withdrawal of application", applicationId, describeError(e));
  }
}
