import "server-only";
import { createHash } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { describeError } from "@/server/log";
import { getStorage } from "@/server/storage";
import { readAtMost } from "@/server/storage/types";
import { extensionOf } from "./file-check";
import { keepFile, writeFile } from "./files";

// Moving the files that were kept in the database into storage, for scripts/move-files-to-storage.ts. The database
// keeps its copy: dropping the `data` columns is a later step of its own (docs/files.md).

const BATCH = 20;
const TABLES = ["image", "resume"] as const;
type Table = (typeof TABLES)[number];
type Row = { id: string; mimeType: string; size: number; storageKey: string | null; data: Uint8Array | null };

const select = { id: true, mimeType: true, size: true, storageKey: true, data: true } as const;
const page = (table: Table, where: { storageKey: null | { not: null } }, after: string): Promise<Row[]> => {
  const query = { where: { ...where, id: { gt: after } }, orderBy: { id: "asc" }, take: BATCH, select } as const;
  return table === "image" ? db.image.findMany(query) : db.resume.findMany(query);
};
const setKey = (tx: Prisma.TransactionClient, table: Table, id: string, storageKey: string) => {
  const change = { where: { id, storageKey: null }, data: { storageKey } };
  return table === "image" ? tx.image.updateMany(change) : tx.resume.updateMany(change);
};

const hash = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");

/** Why the file in storage is not the right one, or null when it is. */
async function problemOf(key: string, { size, data }: Pick<Row, "size" | "data">): Promise<string | null> {
  const file = await getStorage().read(key, { fresh: true });
  if (!file) return "missing in storage";
  const stored = await readAtMost(file.body, size);
  if (stored?.byteLength !== size) return "wrong size in storage";
  return data && hash(stored) !== hash(data) ? "different content in storage" : null;
}

export type CopyReport = { copied: number; problems: string[] };

/** Copies every file that is only in the database, reads each copy back and compares it. Safe to stop and repeat. */
export async function copyFilesToStorage(log: (line: string) => void = () => {}): Promise<CopyReport> {
  const report: CopyReport = { copied: 0, problems: [] };
  for (const table of TABLES) {
    let after = "";
    for (let rows = await page(table, { storageKey: null }, after); rows.length > 0; rows = await page(table, { storageKey: null }, after)) {
      for (const { id, mimeType, data } of rows) {
        after = id;
        try {
          const extension = extensionOf(mimeType);
          if (!data || !extension) throw new Error(`unknown type ${mimeType}`);
          // The same address each time, so a repeated run replaces an unfinished copy
          const key = await writeFile(data, mimeType, `files/${table}-${id}.${extension}`, { overwrite: true });
          const problem = await problemOf(key, { size: data.byteLength, data });
          if (problem) throw new Error(problem);
          // 0: deleted meanwhile, or copied by another run; an unused copy is deleted by the daily task
          const copied = await db.$transaction(async (tx) => {
            const { count } = await setKey(tx, table, id, key);
            if (count > 0) await keepFile(tx, key);
            return count;
          });
          report.copied += copied;
        } catch (error) {
          report.problems.push(`${table} ${id}: ${describeError(error)}`);
        }
      }
      log(`${table}: ${report.copied} files copied so far`);
    }
  }
  return report;
}

export type CheckReport = { checked: number; notCopied: number; problems: string[] };

/** Reads every stored file and compares it with its row, and with the database's copy while there is one. Changes nothing. */
export async function checkStoredFiles(): Promise<CheckReport> {
  const report: CheckReport = { checked: 0, notCopied: 0, problems: [] };
  for (const table of TABLES) {
    const waiting = { where: { storageKey: null } };
    report.notCopied += table === "image" ? await db.image.count(waiting) : await db.resume.count(waiting);
    let after = "";
    for (let rows = await page(table, { storageKey: { not: null } }, after); rows.length > 0; rows = await page(table, { storageKey: { not: null } }, after)) {
      for (const row of rows) {
        after = row.id;
        report.checked++;
        const problem = await problemOf(row.storageKey!, row).catch((error: unknown) => describeError(error));
        if (problem) report.problems.push(`${table} ${row.id}: ${problem}`);
      }
    }
  }
  return report;
}
