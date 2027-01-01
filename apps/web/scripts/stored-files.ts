import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, unlinkSync, utimesSync, writeSync } from "node:fs";
import { join } from "node:path";
import { KEEP_DAYS, UNFINISHED } from "./backup-files";

// Copies of the photos and CVs in the file store (backup-stored-files.ts). A stored file never changes, so each is
// downloaded once. Its copy's time is when the store last had it: that tells how long ago the site deleted it

const DAY_MS = 24 * 60 * 60 * 1000;
/** What services/files.ts and copy-files.ts call the files they keep. Anything else could lead out of the folder */
const KEY = /^files\/([\w-]+\.(jpg|png|webp|pdf|docx?))$/;
const TYPES: Record<string, string> = {
  jpg: "image/jpeg", png: "image/png", webp: "image/webp", pdf: "application/pdf", doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};
const AT_ONCE = 5;

export type Store = {
  /** Every file under `files/` */
  list(): Promise<{ key: string; size: number }[]>;
  /** Null when it was deleted meanwhile */
  read(key: string): Promise<Uint8Array | null>;
  write(key: string, data: Uint8Array, contentType: string): Promise<void>;
};

const keyOf = (name: string) => (KEY.test(`files/${name}`) ? `files/${name}` : null);
const nameOf = (key: string) => KEY.exec(key)?.[1] ?? null;

/** Inside the private folder of the backups */
export function openFilesFolder(backups: string): string {
  const folder = join(backups, "files");
  if (!existsSync(folder)) mkdirSync(folder, { mode: 0o700 });
  return folder;
}

/** Our own copies, and nothing else that lies in the folder */
const copies = (folder: string) =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) => (entry.isFile() && keyOf(entry.name) ? [{ name: entry.name, ...facts(join(folder, entry.name)) }] : []));
const facts = (path: string) => {
  const { size, mtime } = statSync(path);
  return { size, seenAt: mtime };
};

/** Deletes the copies of files that the store last had more than KEEP_DAYS ago, and unfinished ones. Returns how many. */
export function removeOldCopies(folder: string, now: Date): number {
  const unfinished = readdirSync(folder).filter((name) => name.endsWith(UNFINISHED) && keyOf(name.slice(0, -UNFINISHED.length)));
  for (const name of unfinished) unlinkSync(join(folder, name));
  const old = copies(folder).filter(({ seenAt }) => now.getTime() - seenAt.getTime() > KEEP_DAYS * DAY_MS);
  for (const { name } of old) unlinkSync(join(folder, name));
  return old.length;
}

async function inParallel<Item>(items: Item[], work: (item: Item) => Promise<void>) {
  const waiting = [...items];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let item = waiting.shift(); item !== undefined; item = waiting.shift()) await work(item);
  }));
}

/** Whole or not there at all, also when the computer stops in the middle */
function save(path: string, data: Uint8Array) {
  const unfinished = path + UNFINISHED;
  try {
    const file = openSync(unfinished, "w", 0o600);
    try {
      writeSync(file, data);
      fsyncSync(file);
    } finally {
      closeSync(file);
    }
    renameSync(unfinished, path);
  } finally {
    rmSync(unfinished, { force: true });
  }
}

export type CopyResult = { inStore: number; downloaded: number; /** Copies whose file is no longer in the store */ deletedOnSite: number; problems: string[] };

/** Downloads what has no copy yet. A file that fails is named, and the others go on. */
export async function copyFromStore(store: Store, folder: string, now: Date): Promise<CopyResult> {
  const listed = await store.list();
  const have = new Map(copies(folder).map(({ name, size }) => [name, size]));
  // An empty answer for a store that had files is more likely the wrong store or a lost one than everybody leaving
  if (listed.length === 0 && have.size > 0) throw new Error("The store has no files, but there are copies of some here. Is it the right store? Nothing was changed.");

  const result: CopyResult = { inStore: listed.length, downloaded: 0, deletedOnSite: 0, problems: [] };
  const names = new Set<string>();
  await inParallel(listed, async ({ key, size }) => {
    const name = nameOf(key);
    if (!name) return void result.problems.push(`${key}: unknown name`);
    names.add(name);
    const path = join(folder, name);
    try {
      if (have.get(name) !== size) {
        const data = await store.read(key);
        if (!data) return;
        if (data.byteLength !== size) throw new Error(`${data.byteLength} bytes instead of ${size}`);
        save(path, data);
        result.downloaded++;
      }
      utimesSync(path, now, now);
    } catch (error) {
      result.problems.push(`${key}: ${error instanceof Error ? error.message : error}`);
    }
  });
  result.deletedOnSite = [...have.keys()].filter((name) => !names.has(name)).length;
  return result;
}

/** Puts back the files the store had at the last copy and has no more. What the site had deleted before stays deleted. */
export async function copyToStore(store: Store, folder: string): Promise<{ uploaded: number; problems: string[] }> {
  const all = copies(folder);
  const last = Math.max(...all.map(({ seenAt }) => seenAt.getTime()));
  const there = new Set((await store.list()).map(({ key }) => key));
  const missing = all.filter(({ name, seenAt }) => seenAt.getTime() === last && !there.has(keyOf(name)!));
  const result = { uploaded: 0, problems: [] as string[] };
  await inParallel(missing, async ({ name }) => {
    try {
      await store.write(keyOf(name)!, readFileSync(join(folder, name)), TYPES[name.split(".").pop()!]);
      result.uploaded++;
    } catch (error) {
      result.problems.push(`${name}: ${error instanceof Error ? error.message : error}`);
    }
  });
  return result;
}
