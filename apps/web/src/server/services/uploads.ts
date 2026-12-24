import "server-only";
import type { Upload, UploadBody, UploadPurpose, UploadTicket } from "@baito/contracts";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { cleanFileName } from "@/lib/resumes";
import { getStorage } from "@/server/storage";
import { readAtMost } from "@/server/storage/types";
import { checkFile, maxBytesOf, nameFits, tooLarge, type FileErrorKey } from "./file-check";
import { deleteQueuedFiles, keepFile, newKey, queueDeletion, removeNow, writeFile } from "./files";
import { checkLimits } from "./rate-limit";
import { fail, failForm, ok, type Failure, type Result, type Viewer } from "./result";

// A file on its way into the site: the client asks for an address (createUpload), sends the file to storage itself,
// and says so (completeUpload). The server then reads it, checks it and keeps its own copy; what arrived is thrown
// away, so nothing the client does to that address later changes the checked file. withUploads() gives the copy to
// a job, CV or profile.

const MINUTE = 60 * 1000;
/** Time to start sending the file */
const ADDRESS_LIFETIME = 15 * MINUTE;
/** Time to send it and call complete */
const PENDING_LIFETIME = 60 * MINUTE;
/** Time to save the form it was chosen in */
const READY_LIFETIME = 24 * 60 * MINUTE;

type Person = Pick<Viewer, "id" | "role">;
type LimitKey = "tooManyRequests";
type RoleKey = "seekersOnly" | "employersOnly";

function roleProblem({ role }: Person, purpose: UploadPurpose): Failure<RoleKey> | null {
  if (purpose === "JOB_IMAGE") return role === "EMPLOYER" ? null : failForm("FORBIDDEN", "employersOnly");
  if (purpose === "PORTFOLIO" || purpose === "RESUME") return role === "SEEKER" ? null : failForm("FORBIDDEN", "seekersOnly");
  return null;
}

const checkUploadLimits = ({ id }: Person) => checkLimits([["uploadHour", id], ["uploadDay", id]], "tooManyRequests");

/** An address for one file. The body is already checked against the contract: its type and size fit the purpose. */
export async function createUpload(viewer: Person, { purpose, fileName, mimeType, size }: UploadBody): Promise<Result<UploadTicket, RoleKey | LimitKey | "resumeType">> {
  const forbidden = roleProblem(viewer, purpose);
  if (forbidden) return forbidden;
  if (purpose === "RESUME" && !nameFits(fileName, mimeType)) return fail("VALIDATION", { fileName: "resumeType" });
  const limited = await checkUploadLimits(viewer);
  if (limited) return limited;

  const now = Date.now();
  const storageKey = newKey("incoming", mimeType);
  const expiresAt = new Date(now + ADDRESS_LIFETIME);
  const target = await getStorage().createUploadTarget({ key: storageKey, contentType: mimeType, maxBytes: maxBytesOf(purpose), expiresAt });
  const { id } = await db.upload.create({
    data: {
      userId: viewer.id, purpose, storageKey, mimeType, size,
      fileName: purpose === "RESUME" ? cleanFileName(fileName) : null,
      expiresAt: new Date(now + PENDING_LIFETIME),
    },
    select: { id: true },
  });
  return ok({ id, ...target, expiresAt: expiresAt.toISOString() });
}

const uploadSelect = { id: true, purpose: true, status: true, fileName: true, mimeType: true, size: true } as const satisfies Prisma.UploadSelect;

/**
 * The client has sent the file: reads what really arrived, checks it and keeps a cleaned copy. Repeating it gives
 * the same answer. A refused file is deleted together with its upload; one that has not arrived can still be sent.
 */
export async function completeUpload(viewer: Person, id: string): Promise<Result<Upload, FileErrorKey | LimitKey | "uploadInvalid">> {
  const upload = await db.upload.findFirst({ where: { id, userId: viewer.id }, select: { ...uploadSelect, storageKey: true, expiresAt: true } });
  if (!upload) return fail("NOT_FOUND");
  const { storageKey: incoming, expiresAt, ...answer } = upload;
  if (expiresAt <= new Date()) return failForm("VALIDATION", "uploadInvalid");
  if (upload.status === "READY") return ok(answer);

  const arrived = await getStorage().read(incoming, { fresh: true });
  if (!arrived) return failForm("VALIDATION", "uploadInvalid");
  const limited = await checkLimits([["completeUpload", id]], "tooManyRequests");
  if (limited) {
    await arrived.body.cancel();
    return limited;
  }
  const data = await readAtMost(arrived.body, maxBytesOf(upload.purpose));
  const file = data ? await checkFile(upload.purpose, data, upload.fileName) : tooLarge(upload.purpose);

  if (!file.ok) {
    await db.$transaction(async (tx) => {
      const { count } = await tx.upload.deleteMany({ where: { id, status: "PENDING" } });
      if (count > 0) await queueDeletion(tx, incoming, expiresAt);
    });
    await removeNow(incoming);
    return file;
  }

  const { data: bytes, mimeType, fileName } = file.data;
  const storageKey = await writeFile(bytes, mimeType);
  const ready = await db.$transaction(async (tx) => {
    // Of two requests at once only one finds it pending; the copy of the other is deleted by the daily task
    const { count } = await tx.upload.updateMany({
      where: { id, userId: viewer.id, status: "PENDING" },
      data: { status: "READY", storageKey, mimeType, fileName, size: bytes.byteLength, expiresAt: new Date(Date.now() + READY_LIFETIME) },
    });
    if (count === 0) return false;
    await keepFile(tx, storageKey);
    // Also later: until it ends, the address could take a file again
    await queueDeletion(tx, incoming, expiresAt);
    return true;
  });
  if (ready) await removeNow(incoming);
  const saved = await db.upload.findFirst({ where: { id, userId: viewer.id, status: "READY" }, select: uploadSelect });
  // null: the account was deleted, or the other request already used it
  return saved ? ok(saved) : failForm("VALIDATION", "uploadInvalid");
}

/**
 * The same for a file that came through this server with a form (a small one: Vercel refuses requests over 4.5 MB).
 * Gives the id of a completed upload.
 */
export async function receiveUpload(viewer: Person, purpose: UploadPurpose, sent: { data: Uint8Array; fileName: string }): Promise<Result<string, FileErrorKey | LimitKey | RoleKey>> {
  const refused = roleProblem(viewer, purpose) ?? (await checkUploadLimits(viewer));
  if (refused) return refused;
  const file = await checkFile(purpose, sent.data, sent.fileName);
  if (!file.ok) return file;
  const { data, mimeType, fileName } = file.data;
  const storageKey = await writeFile(data, mimeType);
  const { id } = await db.$transaction(async (tx) => {
    await keepFile(tx, storageKey);
    return tx.upload.create({
      data: { userId: viewer.id, purpose, status: "READY", storageKey, mimeType, fileName, size: data.byteLength, expiresAt: new Date(Date.now() + READY_LIFETIME) },
      select: { id: true },
    });
  });
  return ok(id);
}

/** What a row of Image or Resume is made from */
export type UploadedFile = { storageKey: string; mimeType: string; size: number; fileName: string | null };
class UploadInvalid extends Error {}

/**
 * Runs `work` in a transaction that uses up these uploads: the viewer's own, completed, made for this purpose and
 * not used before. If one is not, or `work` throws, nothing has happened and they can be used again.
 */
export async function withUploads<Data>(
  viewer: Person,
  purpose: UploadPurpose,
  ids: string[],
  work: (tx: Prisma.TransactionClient, files: UploadedFile[]) => Promise<Data>,
): Promise<Result<Data, "uploadInvalid">> {
  try {
    const data = await db.$transaction(async (tx) => {
      const usable = { userId: viewer.id, purpose, status: "READY", expiresAt: { gt: new Date() } } as const;
      const files: UploadedFile[] = [];
      for (const id of ids) {
        const file = await tx.upload.findFirst({ where: { id, ...usable }, select: { storageKey: true, mimeType: true, size: true, fileName: true } });
        // Of two requests at once only one deletes the row
        const { count } = file ? await tx.upload.deleteMany({ where: { id, ...usable } }) : { count: 0 };
        if (!file || count === 0) throw new UploadInvalid();
        files.push(file);
      }
      return work(tx, files);
    });
    return ok(data);
  } catch (error) {
    if (error instanceof UploadInvalid) return failForm("VALIDATION", "uploadInvalid");
    throw error;
  }
}

/** Gives up a user's unused uploads, in the transaction that deletes their account. */
export const discardUploadsOf = (userId: string) => db.$executeRaw`
  WITH gone AS (DELETE FROM "Upload" WHERE "userId" = ${userId} RETURNING "storageKey", "status", "expiresAt")
  INSERT INTO "FileDeletion" ("storageKey", "deleteAfter")
  SELECT "storageKey", CASE "status" WHEN 'READY' THEN now() AT TIME ZONE 'UTC' ELSE "expiresAt" END FROM gone
  ON CONFLICT ("storageKey") DO NOTHING`;

/** The daily task: uploads nobody used in time, and every file that has to go. */
export async function cleanUpFiles() {
  const unused = await db.$executeRaw`
    WITH gone AS (DELETE FROM "Upload" WHERE "expiresAt" <= now() AT TIME ZONE 'UTC' RETURNING "storageKey")
    INSERT INTO "FileDeletion" ("storageKey", "deleteAfter") SELECT "storageKey", now() AT TIME ZONE 'UTC' FROM gone
    ON CONFLICT ("storageKey") DO NOTHING`;
  return { unused, ...(await deleteQueuedFiles()) };
}
