import "server-only";
import { cache } from "react";
import type { Prisma } from "@/generated/prisma/client";
import { canWithdraw } from "@/lib/applications";
import { db } from "@/lib/db";
import { hireJobSelect } from "@/lib/hire-queries";
import { acceptedWorkSelect, workForApplicant } from "@/server/services/accepted-work";
import { addressForApplicant, addressRuleSelect } from "@/server/services/company-address";
import { justStarted, visible } from "@/server/services/job-search";
import { markRead } from "@/server/services/notifications";

// Every employer query filters by the job's owner, so an employer only ever reads applications to their own jobs

/** What an employer is told about an application */
const toEmployer = { type: { in: ["NEW_APPLICATION", "APPLICATION_WITHDRAWN"] } } satisfies Prisma.NotificationWhereInput;

const applicant = { select: { id: true, name: true, avatarId: true } } as const;

/** This seeker's application to this job, if any (shown on the job page). */
export function getMyApplication(jobId: string, userId: string) {
  return db.application.findUnique({ where: { jobId_userId: { jobId, userId } }, select: { id: true, status: true, createdAt: true, updatedAt: true } });
}

/** Which of these jobs have a page that opens, as in getActiveJob: not once the listing ended or the employer is gone or blocked. */
export async function getIdsWithPage(jobIds: string[]) {
  const now = new Date();
  const jobs = await db.job.findMany({ where: { id: { in: jobIds }, OR: [visible(now), justStarted(now)] }, select: { id: true } });
  return new Set(jobs.map(({ id }) => id));
}

/** A job seeker's own applications, newest first. `job.hasPage`: whether it can be opened. `address`: where to go, once a private person accepted them. `work`: when and where, once anyone did. */
export async function getSeekerApplications(userId: string) {
  const applications = await db.application.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      status: true,
      createdAt: true,
      updatedAt: true,
      resume: { select: { fileName: true } },
      job: {
        select: {
          ...acceptedWorkSelect,
          ...hireJobSelect,
          id: true,
          title: true,
          company: { select: { name: true, ownerId: true, ...addressRuleSelect.job.select.company.select, ...acceptedWorkSelect.company.select } },
        },
      },
    },
  });
  const withPage = await getIdsWithPage(applications.map(({ job }) => job.id));
  const now = new Date();
  return applications.map((application) => {
    const { id, title, status, company } = application.job;
    const withdrawable = canWithdraw({ status: application.status, answeredAt: application.updatedAt, job: application.job }, now);
    return { ...application, withdrawable, address: addressForApplicant(application), work: workForApplicant(application), job: { id, title, status, hasPage: withPage.has(id), company: { name: company.name, ownerId: company.ownerId } } };
  });
}

/** Applications received by an employer, optionally for one of their jobs */
export const receivedBy = (employerId: string, jobId?: string) => ({ job: { id: jobId, company: { ownerId: employerId } } }) satisfies Prisma.ApplicationWhereInput;
export const receivedSelect = {
  id: true,
  status: true,
  createdAt: true,
  resumeId: true,
  user: applicant,
  job: { select: { id: true, title: true } },
  notifications: { where: toEmployer, select: { readAt: true } },
} as const satisfies Prisma.ApplicationSelect;

/** Not opened by the employer since it came or was withdrawn */
export const isUnseen = ({ notifications }: { notifications: { readAt: Date | null }[] }) => notifications.length === 0 || notifications.some(({ readAt }) => !readAt);

/** The website's list of received applications. The API's list is in services/received-applications.ts */
export function getEmployerApplications(employerId: string, jobId?: string) {
  return db.application.findMany({ where: receivedBy(employerId, jobId), orderBy: { createdAt: "desc" }, select: receivedSelect });
}

/**
 * One application for its employer, with the applicant's profile and contacts; null for anyone else. Of a withdrawn
 * one only the name, photo and dates are left.
 */
export async function getEmployerApplication(employerId: string, applicationId: string) {
  const application = await db.application.findFirst({
    where: { id: applicationId, job: { company: { ownerId: employerId } } },
    select: {
      id: true,
      status: true,
      message: true,
      createdAt: true,
      updatedAt: true,
      resume: { select: { id: true, fileName: true, mimeType: true, size: true } },
      user: { select: { id: true, name: true, avatarId: true, email: true, phone: true, createdAt: true, blockedAt: true, deletedAt: true } },
      job: { select: { id: true, title: true, ...hireJobSelect } },
      notifications: { where: toEmployer, select: { readAt: true } },
    },
  });
  if (application?.status !== "WITHDRAWN") return application;
  return { ...application, message: null, resume: null, user: { ...application.user, email: null, phone: null } };
}

/** The employer opened this application: its notifications no longer count as new. Returns how many did. */
export const markApplicationSeen = (employerId: string, applicationId: string) => markRead({ id: employerId }, { ...toEmployer, applicationId });

/** Number of applications that are new or withdrawn since the employer last looked (menu, tab and home page). */
export const getUnseenApplicationCount = cache((employerId: string) => db.notification.count({ where: { ...toEmployer, userId: employerId, readAt: null } }));

/** The seeker's current CV, for the profile page and the apply form. */
export function getCurrentResume(userId: string) {
  return db.user
    .findUniqueOrThrow({ where: { id: userId }, select: { resume: { select: { id: true, fileName: true, mimeType: true, size: true, createdAt: true } } } })
    .then((u) => u.resume);
}

/** What their list of applications tells a job seeker: answers, and that a job was closed without one */
const answers = { type: { in: ["APPLICATION_STATUS", "JOB_CLOSED"] } } satisfies Prisma.NotificationWhereInput;

/** The job seeker opened their list of applications, which shows every answer. Returns how many were new. */
export const markAnswersSeen = (seekerId: string) => markRead({ id: seekerId }, answers);

/** Number of the employers' answers since the job seeker last opened their list (menu and tab badge). */
export const getUnseenAnswerCount = cache((seekerId: string) => db.notification.count({ where: { ...answers, userId: seekerId, readAt: null } }));
