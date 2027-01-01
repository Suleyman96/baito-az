import "server-only";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import type { Prisma } from "@/generated/prisma/client";
import { canViewResume } from "@/lib/applications";
import { db } from "@/lib/db";
import { IMAGE_SIZES, type ImageSize } from "@/lib/images";
import { describeError } from "@/server/log";
import { getStorage } from "@/server/storage";
import { extensionOf } from "./file-check";
import type { Viewer } from "./result";

// Stored files: writing, reading and deleting them. Storage is not part of a database transaction, so a file is
// noted in FileDeletion before it is written and before it is given up. Whatever stops in between, the daily task
// finds it there and no file is left behind.

const HOUR = 60 * 60 * 1000;
const DELETE_BATCH = 100;
/** The database's clock can be a little ahead of this server's */
const CLOCK_DIFFERENCE = 5_000;

type Tx = Prisma.TransactionClient;

/** "incoming": where clients send files. "files": checked ones, whose addresses no client ever knows */
export const newKey = (folder: "incoming" | "files", mimeType: string) => `${folder}/${randomUUID()}.${extensionOf(mimeType)}`;

export async function queueDeletion(tx: Tx, storageKey: string, deleteAfter: Date) {
  await tx.fileDeletion.upsert({ where: { storageKey }, create: { storageKey, deleteAfter }, update: { deleteAfter } });
}

/** Stores a checked file. It is deleted again within a day unless keepFile() is called for it. */
export async function writeFile(data: Uint8Array, mimeType: string, storageKey = newKey("files", mimeType), options?: { overwrite?: boolean }): Promise<string> {
  await queueDeletion(db, storageKey, new Date(Date.now() + HOUR));
  await getStorage().write(storageKey, data, mimeType, options);
  return storageKey;
}

/** The file belongs to a row now; call it in the transaction that writes the row. */
export async function keepFile(tx: Tx, storageKey: string) {
  const { count } = await tx.fileDeletion.deleteMany({ where: { storageKey } });
  // Took more than an hour: the file is being deleted or is gone
  if (count === 0) throw new Error("The stored file was given up");
}

/** Tries to delete a file that is queued for later anyway. */
export async function removeNow(storageKey: string) {
  try {
    await getStorage().remove([storageKey]);
  } catch (error) {
    console.error("Deleting a stored file failed, the daily task repeats it:", describeError(error));
  }
}

/**
 * Deletes the files that are due. Run it after a change that can have deleted pictures or CVs, once the answer is
 * sent, and daily. Never throws: what storage does not delete now stays in the list for the next run.
 */
export async function deleteQueuedFiles(): Promise<{ deleted: number; failed: boolean }> {
  let deleted = 0;
  try {
    for (;;) {
      const due = { deleteAfter: { lte: new Date(Date.now() + CLOCK_DIFFERENCE) } };
      const rows = await db.fileDeletion.findMany({ where: due, orderBy: { deleteAfter: "asc" }, take: DELETE_BATCH });
      if (rows.length === 0) return { deleted, failed: false };
      const keys = rows.map(({ storageKey }) => storageKey);
      await getStorage().remove(keys);
      await db.fileDeletion.deleteMany({ where: { storageKey: { in: keys }, ...due } });
      deleted += keys.length;
    }
  } catch (error) {
    console.error("Deleting stored files failed, the daily task repeats it:", describeError(error));
    return { deleted, failed: true };
  }
}

export type OpenFile = { body: ReadableStream<Uint8Array>; mimeType: string };

/**
 * From storage, or from the database for files that were never copied. The bytes in the database are also the
 * answer when storage fails or lost the file, as long as that column exists. Always a stream: Vercel limits the
 * size of other answers.
 */
async function open(storageKey: string | null, readOld: () => Promise<{ data: Uint8Array<ArrayBuffer> | null } | null>): Promise<ReadableStream<Uint8Array> | null> {
  let problem: unknown = null;
  if (storageKey) {
    try {
      const file = await getStorage().read(storageKey);
      if (file) return file.body;
      problem = new Error("A stored file is missing");
    } catch (error) {
      problem = error;
    }
    console.error("Reading a stored file failed:", describeError(problem));
  }
  const old = await readOld();
  if (old?.data) return new Blob([old.data]).stream();
  if (problem) throw problem;
  return null;
}

/** Pictures are public: profile photos, job photos and work samples. */
export async function openImage(id: string): Promise<OpenFile | null> {
  // PostgreSQL text cannot hold a zero character, so nothing has such an id
  if (id.includes("\0")) return null;
  const image = await db.image.findUnique({ where: { id }, select: { storageKey: true, mimeType: true } });
  const body = image && (await open(image.storageKey, () => db.image.findUnique({ where: { id }, select: { data: true } })));
  return body ? { body, mimeType: image.mimeType } : null;
}

/**
 * A picture with its shorter side no longer than asked. One that is smaller already, or cannot be opened, stays as it
 * is. Made anew for every browser, which then keeps it for a week: nothing more is stored or has to be deleted.
 */
export async function shrinkImage({ body, mimeType }: OpenFile, size: ImageSize): Promise<{ body: BodyInit; mimeType: string }> {
  const original = new Uint8Array(await new Response(body).arrayBuffer());
  const side = IMAGE_SIZES[size];
  try {
    const small = await sharp(original).autoOrient().resize({ width: side, height: side, fit: "outside", withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
    if (small.byteLength < original.byteLength) return { body: new Uint8Array(small), mimeType: "image/webp" };
  } catch {
    // An old picture that was never drawn anew
  }
  return { body: original, mimeType };
}

/** null for everyone who may not read this CV, as for one that does not exist. */
export async function openResume(viewer: Pick<Viewer, "id" | "role"> | null, id: string): Promise<(OpenFile & { fileName: string }) | null> {
  // PostgreSQL text cannot hold a zero character, so nothing has such an id
  if (id.includes("\0")) return null;
  const resume = await db.resume.findUnique({
    where: { id },
    select: { storageKey: true, mimeType: true, fileName: true, ownerId: true, applications: { select: { job: { select: { company: { select: { ownerId: true } } } } } } },
  });
  if (!resume) return null;
  const sentTo = resume.applications.map(({ job }) => job.company.ownerId);
  if (!canViewResume(viewer, { ownerId: resume.ownerId, sentTo })) return null;
  const body = await open(resume.storageKey, () => db.resume.findUnique({ where: { id }, select: { data: true } }));
  return body && { body, mimeType: resume.mimeType, fileName: resume.fileName };
}
