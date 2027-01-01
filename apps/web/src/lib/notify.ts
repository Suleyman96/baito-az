import "server-only";
import { defaultLocale } from "@/i18n/config";
import type { EmployerStatus } from "@/lib/applications";
import { db } from "@/lib/db";
import { mailer } from "@/lib/mailer";
import { notificationKey } from "@/lib/notification-key";
import { appUrl, buildAnswerEmail, buildApplicationEmail, buildOfferEmail, buildReviewEmail, buildWithdrawalEmail, deliver } from "@/lib/notification-email";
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

/** An answer the job seeker has not looked at yet is emailed at most once in this time, however often it changes */
const ANSWER_EMAIL_EVERY = 24 * 60 * 60 * 1000;

/**
 * Tells the job seeker about the employer's answer, which setApplicationStatus has recorded: a push message, and an
 * email when they were accepted or rejected. The email only says that there is an answer, so one is enough until they
 * have seen it: the page it leads to always shows the newest.
 */
export async function notifyAnswer(applicationId: string, status: EmployerStatus) {
  const sendKey = notificationKey.applicationStatus(applicationId, status);
  await sendPush({ sendKey });
  if (status !== "ACCEPTED" && status !== "REJECTED") return;
  try {
    const notification = await db.notification.findUnique({
      where: { sendKey },
      select: { id: true, emailStatus: true, readAt: true, application: { select: { updatedAt: true, user: { select: { email: true } }, job: { select: { title: true } } } } },
    });
    // Changed again or withdrawn in this very moment, or seen already
    if (!notification?.application || notification.readAt || notification.emailStatus === "SENT") return;
    const { updatedAt, user, job } = notification.application;

    const now = new Date();
    const sending = !!user.email && mailer.configured;
    if (sending) {
      // Claimed before sending, so two changes at once send one email. updatedAt stays: it is the date of the answer
      const { count } = await db.application.updateMany({
        where: { id: applicationId, updatedAt, OR: [{ answerEmailedAt: null }, { answerEmailedAt: { lte: new Date(now.getTime() - ANSWER_EMAIL_EVERY) } }] },
        data: { answerEmailedAt: now, updatedAt },
      });
      if (count === 0) return;
    }
    const email = user.email
      ? buildAnswerEmail({ to: user.email, jobTitle: job.title, link: `${appUrl()}/${EMAIL_LANG}/my/applications`, lang: EMAIL_LANG, idempotencyKey: `application-answer/${notification.id}` })
      : null;
    const result = await deliver(notification.emailStatus, email, mailer);
    if (sending && result?.emailStatus === "FAILED") {
      await db.application.updateMany({ where: { id: applicationId, updatedAt, answerEmailedAt: now }, data: { answerEmailedAt: null, updatedAt } });
    }
    // Many: the notification is gone when the answer changed meanwhile
    if (result) await db.notification.updateMany({ where: { id: notification.id }, data: result });
  } catch (e) {
    console.error("Could not email the answer to application", applicationId, describeError(e));
  }
}

/** Tells the employer that an admin approved or rejected their job, which reviewJob has recorded: a push message and an email. */
export async function notifyReview(jobId: string) {
  const sendKey = notificationKey.jobReviewed(jobId);
  await sendPush({ sendKey });
  try {
    const notification = await db.notification.findUnique({
      where: { sendKey },
      select: { id: true, type: true, emailStatus: true, user: { select: { email: true } }, job: { select: { title: true, rejectReason: true } } },
    });
    if (!notification?.job) return;
    const { type, user, job } = notification;
    const email = user.email
      ? buildReviewEmail({
          to: user.email,
          jobTitle: job.title,
          approved: type === "JOB_APPROVED",
          reason: job.rejectReason,
          link: `${appUrl()}/${EMAIL_LANG}/my/jobs`,
          lang: EMAIL_LANG,
          idempotencyKey: `job-review/${notification.id}`,
        })
      : null;
    const result = await deliver(notification.emailStatus, email, mailer);
    if (result) await db.notification.updateMany({ where: { id: notification.id }, data: result });
  } catch (e) {
    console.error("Could not email the review of job", jobId, describeError(e));
  }
}

/** Tells the job seeker about an offer that sendOffer has recorded: a push message and an email. */
export const notifyOffer = (offerId: string) => notifyAboutOffer(offerId, "offer");

/** Tells the employer that their offer was answered, which replyToOffer has recorded, in the same way. */
export const notifyOfferReply = (offerId: string) => notifyAboutOffer(offerId, "reply");

/** Tells the other side that an accepted offer was cancelled, which cancelOffer has recorded, in the same way. */
export const notifyOfferCancelled = (offerId: string) => notifyAboutOffer(offerId, "cancel");

const OFFER_KEYS = { offer: notificationKey.newOffer, reply: notificationKey.offerReply, cancel: notificationKey.offerCancelled };

async function notifyAboutOffer(offerId: string, kind: keyof typeof OFFER_KEYS) {
  const sendKey = OFFER_KEYS[kind](offerId);
  await sendPush({ sendKey });
  try {
    const notification = await db.notification.findUnique({
      where: { sendKey },
      select: { id: true, emailStatus: true, readAt: true, user: { select: { email: true } }, offer: { select: { job: { select: { title: true } } } } },
    });
    // Gone with a deleted account, or seen already
    if (!notification?.offer || notification.readAt) return;
    const { user, offer } = notification;
    const email = user.email
      ? buildOfferEmail({
          to: user.email,
          kind,
          jobTitle: offer.job?.title ?? null,
          link: `${appUrl()}/${EMAIL_LANG}/my/offers`,
          lang: EMAIL_LANG,
          idempotencyKey: `job-${kind}/${notification.id}`,
        })
      : null;
    const result = await deliver(notification.emailStatus, email, mailer);
    if (result) await db.notification.updateMany({ where: { id: notification.id }, data: result });
  } catch (e) {
    console.error("Could not email about job offer", offerId, describeError(e));
  }
}
