import "server-only";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { DELETED_USER_NAME } from "@/lib/auth/deleted-user";
import { db } from "@/lib/db";
import { NO_POSITION } from "@/lib/geo";
import { checkCurrentPassword } from "./passwords";
import { fail, failForm, ok, type Result, type Viewer } from "./result";
import { discardUploadsOf } from "./uploads";

/**
 * Deletes the viewer's own profile after they confirm and give their current password. Every login ends with it.
 * The caller runs deleteQueuedFiles() after its answer.
 */
export async function deleteOwnAccount(
  viewer: Viewer,
  { confirm, password }: { confirm: boolean; password: string },
): Promise<Result<null, "deleteNotAllowed" | "confirmRequired" | "currentPasswordWrong" | "tooManyAttempts">> {
  // Admin accounts run the site; they are not removed from a profile page
  if (viewer.role === "ADMIN") return failForm("FORBIDDEN", "deleteNotAllowed");
  if (!confirm) return fail("VALIDATION", { confirm: "confirmRequired" });
  if (!password) return fail("VALIDATION", { password: "currentPasswordWrong" });
  const checked = await checkCurrentPassword(viewer, password, "password");
  if (!checked.ok) return checked;
  await softDeleteUser(viewer.id);
  return ok(null);
}

/**
 * Deletes a profile without breaking other people's records. The User row stays (soft delete), so
 * the employer's received applications, the seeker's employers' jobs, reviews and offers that the
 * other side answered keep their history; everything personal is removed or cleared:
 * - contacts, photo, social links, CVs, saved jobs, job alerts, notifications, the worker profile and its portfolio are deleted;
 * - email and phone are freed, so the person can register again with them;
 * - the employer's open jobs are closed and lose their map point, the company page is hidden and its name freed;
 * - open offers to or from the user are withdrawn; every session and password reset link ends;
 * - the texts of their messages are cleared; what the other person wrote stays with that person;
 * - reports by and about them stay for the admins, without their name.
 * One transaction: either all of it happens or none. The stored files of what is deleted are queued in it; the
 * caller runs deleteQueuedFiles() after its answer.
 */
export async function softDeleteUser(userId: string) {
  // No one can log in with this: the password is unknown and email/phone are gone
  const passwordHash = await bcrypt.hash(randomUUID(), 10);

  await db.$transaction([
    // First: a profile being saved in this moment is finished before, or refused after
    db.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`,
    db.image.deleteMany({ where: { avatarOf: { id: userId } } }),
    db.job.updateMany({ where: { company: { ownerId: userId }, status: { in: ["PENDING", "ACTIVE"] } }, data: { status: "CLOSED" } }),
    db.job.updateMany({ where: { company: { ownerId: userId } }, data: { contactPhone: null, ...NO_POSITION } }),
    db.company.updateMany({
      where: { ownerId: userId },
      data: { name: DELETED_USER_NAME, nameKey: null, description: null, phone: null, address: null, latitude: null, longitude: null },
    }),
    db.workerProfile.deleteMany({ where: { userId } }),
    db.savedJob.deleteMany({ where: { userId } }),
    db.jobAlert.deleteMany({ where: { userId } }),
    db.notification.deleteMany({ where: { userId } }),
    db.jobOffer.deleteMany({ where: { status: "PENDING", OR: [{ employerId: userId }, { workerId: userId }] } }),
    db.user.update({
      where: { id: userId },
      data: {
        deletedAt: new Date(),
        name: DELETED_USER_NAME,
        email: null,
        phone: null,
        phoneVerifiedAt: null,
        whatsappPhone: null,
        whatsappVerifiedAt: null,
        passwordHash,
        resumeId: null,
        instagram: null,
        facebook: null,
        tiktok: null,
        whatsapp: null,
        telegram: null,
      },
    }),
    // Applications keep their row; their CV link becomes empty (onDelete: SetNull)
    db.resume.deleteMany({ where: { ownerId: userId } }),
    db.session.deleteMany({ where: { userId } }),
    db.passwordResetToken.deleteMany({ where: { userId } }),
    db.phoneCode.deleteMany({ where: { userId } }),
    discardUploadsOf(userId),
    // The other person keeps the conversation with their own messages; it goes when both are gone
    db.message.updateMany({ where: { OR: [{ fromEmployer: true, conversation: { employerId: userId } }, { fromEmployer: false, conversation: { seekerId: userId } }] }, data: { text: null } }),
    db.conversation.deleteMany({ where: { OR: [{ employerId: userId, seeker: { deletedAt: { not: null } } }, { seekerId: userId, employer: { deletedAt: { not: null } } }] } }),
  ]);
}
