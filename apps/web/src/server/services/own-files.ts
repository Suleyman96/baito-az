import "server-only";
import type { ApiImage, Resume } from "@baito/contracts";
import { resumeSchema } from "@baito/contracts";
import type { Prisma } from "@/generated/prisma/client";
import { apiImage } from "./job-view";
import { failForm, type Result, type Viewer } from "./result";
import { withUploads } from "./uploads";

// The user's own photo and CV. After a change the caller runs deleteQueuedFiles() once its answer is sent.

type Person = Pick<Viewer, "id" | "role">;

/** The user's row, held until the transaction ends: two changes at once would leave the first one's file behind */
async function lockUser(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${id} FOR UPDATE`;
  return tx.user.findUniqueOrThrow({ where: { id }, select: { avatarId: true, resumeId: true } });
}

/** Sets, replaces or (null) removes the profile photo, which is also an employer's logo. */
export function setAvatar(viewer: Person, uploadId: string | null): Promise<Result<{ avatar: ApiImage | null }, "uploadInvalid">> {
  return withUploads(viewer, "AVATAR", uploadId ? [uploadId] : [], async (tx, [file]) => {
    const { avatarId: old } = await lockUser(tx, viewer.id);
    const image = file && (await tx.image.create({ data: { storageKey: file.storageKey, mimeType: file.mimeType, size: file.size }, select: { id: true } }));
    await tx.user.update({ where: { id: viewer.id }, data: { avatarId: image?.id ?? null } });
    // The replaced photo is not used anywhere else
    if (old) await tx.image.deleteMany({ where: { id: old } });
    return { avatar: image ? apiImage(image.id) : null };
  });
}

/**
 * Sets, replaces or (null) removes the CV sent with new applications. A new row each time: employers who already
 * received the old one keep seeing what was sent. One that was never sent is deleted.
 */
export async function setResume(viewer: Person, uploadId: string | null): Promise<Result<{ resume: Resume | null }, "uploadInvalid" | "seekersOnly">> {
  if (viewer.role !== "SEEKER") return failForm("FORBIDDEN", "seekersOnly");
  return withUploads(viewer, "RESUME", uploadId ? [uploadId] : [], async (tx, [file]) => {
    const { resumeId: old } = await lockUser(tx, viewer.id);
    const resume =
      file &&
      (await tx.resume.create({
        data: { ownerId: viewer.id, storageKey: file.storageKey, mimeType: file.mimeType, size: file.size, fileName: file.fileName ?? "cv" },
        select: { id: true, fileName: true, mimeType: true, size: true, createdAt: true },
      }));
    await tx.user.update({ where: { id: viewer.id }, data: { resumeId: resume?.id ?? null } });
    if (old) await tx.resume.deleteMany({ where: { id: old, currentOf: null, applications: { none: {} } } });
    return { resume: resume ? resumeSchema.parse({ ...resume, createdAt: resume.createdAt.toISOString() }) : null };
  });
}
