import "server-only";
import type { ApplicationStatus, JobStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import type { Viewer } from "./result";

// A company's written address is public. A private person's (nameKey is null) may be their home, so everyone else
// sees only the village and the rounded map point. Every place that reads Company.address for someone other than
// its owner goes through this file.

type AddressViewer = Pick<Viewer, "id" | "role"> | null;

/** What an application must be read with to decide whether its applicant sees the address */
export const addressRuleSelect = {
  status: true,
  job: { select: { status: true, company: { select: { nameKey: true, address: true, owner: { select: { blockedAt: true } } } } } },
} as const;
type ApplicationForAddress = {
  status: ApplicationStatus;
  job: { status: JobStatus; company: { nameKey: string | null; address: string | null; owner: { blockedAt: Date | null } } };
};

/**
 * The private person's address for the applicant they accepted; null for every other application, and for
 * companies, whose address is public anyway. It stays while the work is ahead, also when the job is closed or its
 * listing ended, and goes when the employer marks the job as completed, changes the answer or is blocked.
 */
export function addressForApplicant({ status, job }: ApplicationForAddress): string | null {
  const { nameKey, address, owner } = job.company;
  return nameKey === null && status === "ACCEPTED" && job.status !== "COMPLETED" && !owner.blockedAt ? address : null;
}

/** The address as this viewer may see it on the company's page or, with `jobId`, on that job's page. */
export async function getVisibleAddress(
  viewer: AddressViewer,
  company: { ownerId: string; nameKey: string | null; address: string | null },
  jobId?: string,
): Promise<string | null> {
  if (company.nameKey !== null || !company.address) return company.address;
  if (!viewer) return null;
  if (viewer.role === "ADMIN" || viewer.id === company.ownerId) return company.address;
  if (viewer.role !== "SEEKER" || !jobId) return null;
  const application = await db.application.findUnique({ where: { jobId_userId: { jobId, userId: viewer.id } }, select: addressRuleSelect });
  return application && addressForApplicant(application);
}
