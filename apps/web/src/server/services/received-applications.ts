import "server-only";
import { receivedApplicationDetailSchema, type ReceivedApplicationDetail, type ReceivedApplicationsPage, type ReceivedApplicationsQuery } from "@baito/contracts";
import { getEmployerApplication, getUnseenApplicationCount, isUnseen, markApplicationSeen, receivedBy, receivedSelect } from "@/lib/application-queries";
import type { EmployerStatus } from "@/lib/applications";
import { db } from "@/lib/db";
import { canHire, isSettled } from "@/lib/hires";
import { getRatingSummary } from "@/lib/review-queries";
import { setApplicationStatus } from "./applications";
import { apiImage } from "./job-view";
import { readCursor, toPage } from "./pages";
import { fail, failForm, ok, type Result, type Viewer } from "./result";

// Applications to an employer's jobs as the API shows them. The queries are the website's and find only the employer's own

type Person = Pick<Viewer, "id" | "role">;

const toApplicant = ({ id, name, avatarId }: { id: string; name: string; avatarId: string | null }) => ({ id, name, avatar: avatarId ? apiImage(avatarId) : null });

/** GET /me/received-applications, newest first. Marks nothing as seen. */
export async function listReceivedApplications(viewer: Person, { jobId, ...query }: ReceivedApplicationsQuery): Promise<Result<ReceivedApplicationsPage>> {
  const cursor = readCursor(query);
  if (!cursor.ok) return cursor;
  const after = cursor.data;
  const [rows, newCount] = await Promise.all([
    db.application.findMany({
      where: { ...receivedBy(viewer.id, jobId), ...(after ? { OR: [{ createdAt: { lt: after.createdAt } }, { createdAt: after.createdAt, id: { lt: after.id } }] } : {}) },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: query.limit + 1,
      select: receivedSelect,
    }),
    getUnseenApplicationCount(viewer.id),
  ]);
  const page = toPage(rows, query.limit, (row) => row, (row) => ({
    id: row.id,
    status: row.status,
    isNew: isUnseen(row),
    hasResume: row.resumeId !== null,
    applicant: toApplicant(row.user),
    job: row.job,
    createdAt: row.createdAt.toISOString(),
  }));
  return ok({ ...page, newCount });
}

/** GET /me/received-applications/{id}. The employer has opened it: its notifications count as read from then on. */
export async function getReceivedApplication(viewer: Person, id: string, now = new Date()): Promise<Result<ReceivedApplicationDetail>> {
  const application = await getEmployerApplication(viewer.id, id);
  if (!application) return fail("NOT_FOUND");
  const { user, job, status, resume, updatedAt } = application;
  const [rating] = await Promise.all([getRatingSummary(user.id), markApplicationSeen(viewer.id, id)]);
  // Parsed because a CV's type is plain text in the database
  return ok(
    receivedApplicationDetailSchema.parse({
      id,
      status,
      isNew: isUnseen(application),
      hasResume: resume !== null,
      applicant: { ...toApplicant(user), memberSince: user.createdAt.toISOString(), rating, phone: user.phone, email: user.email, hasPage: !user.blockedAt && !user.deletedAt },
      job: { id: job.id, title: job.title },
      createdAt: application.createdAt.toISOString(),
      message: application.message,
      resume,
      canAccept: status !== "WITHDRAWN" && status !== "ACCEPTED" && canHire(job, now),
      canReject: status === "NEW" || status === "REVIEWED" || (status === "ACCEPTED" && !isSettled({ hiredAt: updatedAt, job }, now)),
      updatedAt: updatedAt.toISOString(),
    }),
  );
}

/** POST /me/received-applications/{id}/answer. After its answer the caller runs notifyAnswer(id, status). */
export async function answerApplication(viewer: Person, id: string, status: EmployerStatus): Promise<Result<ReceivedApplicationDetail>> {
  const answered = await setApplicationStatus(viewer, id, status);
  if (answered.ok) return getReceivedApplication(viewer, id);
  // Told apart for the app, which still shows the application as it was
  const own = await db.application.count({ where: { id, ...receivedBy(viewer.id) } });
  return own > 0 ? failForm("CONFLICT", "answerClosed") : fail("NOT_FOUND");
}
