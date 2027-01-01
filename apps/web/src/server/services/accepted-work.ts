import "server-only";
import type { AcceptedWork } from "@baito/contracts";
import type { ApplicationStatus, JobStatus } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { contactRuleSelect, publicContact } from "./job-contact";

/** What an application's job must be read with to tell the accepted applicant when and where they work, and whom to call */
export const acceptedWorkSelect = {
  status: true,
  workStart: true,
  durationHours: true,
  location: { select: { id: true, name: true, district: { select: { slug: true } } } },
  ...contactRuleSelect,
  company: { select: { ...contactRuleSelect.company.select, owner: { select: { id: true, blockedAt: true, deletedAt: true } } } },
} as const satisfies Prisma.JobSelect;

type Row = {
  status: ApplicationStatus;
  job: Parameters<typeof publicContact>[0] & {
    status: JobStatus;
    workStart: Date | null;
    durationHours: number | null;
    location: { id: number; name: string; district: { slug: string } };
    company: { owner: { id: string; blockedAt: Date | null; deletedAt: Date | null } };
  };
};

/**
 * Is this applicant hired for work that is still ahead? Also when the job is closed or its listing ended, which
 * takes its page away. Not once the job is completed, the answer has changed, or the employer is blocked or gone.
 */
const isHired = ({ status, job }: Row) => status === "ACCEPTED" && job.status !== "COMPLETED" && !job.company.owner.blockedAt && !job.company.owner.deletedAt;

/**
 * When and where the accepted applicant works, and how to reach the employer; null for every other application. The
 * contact is the public one of the job, also when its page is gone. The place is the village or town only: the written
 * address has its own rule (company-address.ts).
 */
export function workForApplicant(application: Row): AcceptedWork | null {
  if (!isHired(application)) return null;
  const { workStart, durationHours, location } = application.job;
  return {
    workStart: workStart?.toISOString() ?? null,
    durationHours,
    place: { district: location.district.slug, locationId: location.id, name: location.name },
    contact: publicContact(application.job),
    employerId: application.job.company.owner.id,
  };
}
