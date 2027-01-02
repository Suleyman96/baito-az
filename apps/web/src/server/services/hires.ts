import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { getIdsWithPage } from "@/lib/application-queries";
import { db } from "@/lib/db";
import { readHires } from "@/lib/hire-queries";
import { byJob, hasNewDate, isPast, reviewsOpenAt, sortHires, workEnd } from "@/lib/hires";
import { getPendingReviews } from "@/lib/review-queries";
import { acceptedWorkSelect, workForApplicant } from "./accepted-work";
import { addressForApplicant, addressRuleSelect } from "./company-address";
import { apiImage } from "./job-view";
import type { Viewer } from "./result";

// The work a job seeker got, and the workers an employer hired: now and in the past. Everything is read through the
// viewer's own id. An accepted offer shares no contact and no written address, as on the offers page; only an accepted
// application does

type Person = Pick<Viewer, "id"> & { role: "SEEKER" | "EMPLOYER" };

/** Jobs on one page of the past; what is current is always shown in full */
export const JOBS_PER_PAGE = 20;

const jobSelect = {
  ...acceptedWorkSelect,
  id: true, title: true, employmentType: true, salaryMin: true, salaryMax: true, payPeriod: true,
  _count: { select: { applications: { where: { status: { in: ["NEW", "REVIEWED"] } } } } },
  company: {
    select: {
      ...addressRuleSelect.job.select.company.select,
      ...acceptedWorkSelect.company.select,
      id: true, name: true,
      owner: { select: { id: true, avatarId: true, blockedAt: true, deletedAt: true } },
    },
  },
} as const satisfies Prisma.JobSelect;

const workerSelect = { id: true, name: true, avatarId: true, phone: true, blockedAt: true, deletedAt: true } as const satisfies Prisma.UserSelect;

/** How many people work for the employer now and did before, or how many jobs the job seeker has and had */
export async function countWork(viewer: Person, now = new Date()) {
  const hires = await readHires(viewer.id, viewer.role);
  const past = hires.filter((hire) => isPast(hire, now)).length;
  return { current: hires.length - past, past };
}

/** One page of the viewer's current or past work, by job, and how many there are of each. */
export async function listWork(viewer: Person, { past, page }: { past: boolean; page: number }, now = new Date()) {
  const hires = await readHires(viewer.id, viewer.role);
  const [current, over] = [hires.filter((hire) => !isPast(hire, now)), hires.filter((hire) => isPast(hire, now))];
  const groups = byJob(sortHires(past ? over : current, past));
  const pageCount = past ? Math.max(1, Math.ceil(groups.length / JOBS_PER_PAGE)) : 1;
  const shownPage = Math.min(page, pageCount);
  const shown = past ? groups.slice((shownPage - 1) * JOBS_PER_PAGE, shownPage * JOBS_PER_PAGE) : groups;

  const jobIds = shown.map(([{ jobId }]) => jobId);
  const [jobs, withPage, pending, workers] = await Promise.all([
    db.job.findMany({ where: { id: { in: jobIds } }, select: jobSelect }),
    getIdsWithPage(jobIds),
    getPendingReviews(viewer),
    viewer.role === "EMPLOYER" ? db.user.findMany({ where: { id: { in: shown.flat().map(({ workerId }) => workerId) } }, select: workerSelect }) : [],
  ]);
  const jobById = new Map(jobs.map((job) => [job.id, job]));
  const workerById = new Map(workers.map((worker) => [worker.id, worker]));
  const toReview = new Set(pending.map(({ job, subject }) => `${job.id}:${subject.id}`));

  const items = shown.flatMap((group) => {
    const job = jobById.get(group[0].jobId);
    if (!job) return []; // Deleted in this very moment
    const { owner } = job.company;
    // With a new date, the job's date is not when these people worked
    const dated = !hasNewDate(group[0]);
    const end = workEnd(group[0].job);
    const started = job.employmentType !== "ONE_DAY" || (!!job.workStart && job.workStart <= now);
    return [
      {
        id: job.id,
        /** A job can be there twice: once more for those hired for an earlier date */
        key: `${job.id}:${dated}`,
        title: job.title,
        employmentType: job.employmentType,
        hasPage: withPage.has(job.id),
        completed: job.status === "COMPLETED",
        workStart: dated ? job.workStart : null,
        durationHours: job.durationHours,
        pay: { salaryMin: job.salaryMin, salaryMax: job.salaryMax, payPeriod: job.payPeriod },
        place: { id: job.location.id, name: job.location.name, district: job.location.district },
        /** The employer can say that the work is done: not before it starts, and not when only an earlier date is meant */
        canComplete: viewer.role === "EMPLOYER" && dated && started && (job.status === "ACTIVE" || job.status === "CLOSED" || job.status === "ARCHIVED"),
        ended: dated && !!end && end <= now,
        unanswered: job._count.applications > 0,
        company: { id: job.company.id, ownerId: owner.id, name: job.company.name, avatarId: owner.avatarId, hasPage: !owner.blockedAt && !owner.deletedAt, isPrivatePerson: job.company.nameKey === null },
        hires: group.map((hire) => {
          const application = hire.source === "application" ? { status: "ACCEPTED" as const, job } : null;
          const worker = workerById.get(hire.workerId);
          const reachable = !!worker && !worker.blockedAt && !worker.deletedAt;
          const reviewsFrom = reviewsOpenAt(hire);
          return {
            id: hire.id,
            source: hire.source,
            hiredAt: hire.hiredAt,
            canReview: toReview.has(`${job.id}:${viewer.role === "EMPLOYER" ? hire.workerId : owner.id}`),
            /** When that will be possible, if it is not yet */
            reviewsFrom: reviewsFrom && reviewsFrom > now ? reviewsFrom : null,
            /** For the job seeker: how to reach the employer, and a private person's address */
            contact: viewer.role === "SEEKER" && application && dated ? (workForApplicant(application)?.contact ?? null) : null,
            address: viewer.role === "SEEKER" && application && dated ? addressForApplicant(application) : null,
            /** For the employer. The number only while the work is ahead; later it is in the application */
            worker: worker ? { id: worker.id, name: worker.name, avatarId: worker.avatarId, hasPage: reachable, phone: application && reachable && !past ? worker.phone : null } : null,
          };
        }),
      },
    ];
  });
  return { items, page: shownPage, pageCount, currentCount: current.length, pastCount: over.length };
}

/** Accepted offers about no job in particular, the newest of each pair. They have no date, place or end. */
export async function listGeneralAgreements({ id, role }: Person) {
  const offers = await db.jobOffer.findMany({
    where: { status: "ACCEPTED", jobId: null, ...(role === "SEEKER" ? { workerId: id } : { employerId: id }) },
    orderBy: [{ respondedAt: "desc" }, { id: "desc" }],
    distinct: ["employerId", "workerId"],
    select: {
      id: true, createdAt: true, respondedAt: true,
      worker: { select: { id: true, name: true, avatarId: true, blockedAt: true, deletedAt: true } },
      employer: { select: { id: true, name: true, avatarId: true, blockedAt: true, deletedAt: true, company: { select: { name: true } } } },
    },
  });
  return offers.map(({ id, createdAt, respondedAt, worker, employer }) => {
    const person = role === "EMPLOYER" ? worker : employer;
    return {
      id,
      agreedAt: respondedAt ?? createdAt,
      /** null: blocked or deleted, no one to write to */
      personId: person.blockedAt || person.deletedAt ? null : person.id,
      name: (person === employer && !employer.deletedAt && employer.company?.name) || person.name,
      avatarId: person.avatarId,
    };
  });
}
/** An agreement as the API shows it, to either side */
export const toApiAgreement = ({ id, agreedAt, personId, name, avatarId }: Awaited<ReturnType<typeof listGeneralAgreements>>[number]) => ({
  id,
  agreedAt: agreedAt.toISOString(),
  personId,
  name,
  avatar: avatarId ? apiImage(avatarId) : null,
});
export type WorkItem = Awaited<ReturnType<typeof listWork>>["items"][number];
