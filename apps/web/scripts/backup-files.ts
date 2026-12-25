import { existsSync, lstatSync, mkdirSync, readdirSync, realpathSync, unlinkSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";
import { databaseTarget } from "./database-target";

// Names, folder and age of the database backups (backup-database.ts, restore-database.ts)

/** The privacy policy promises this limit (src/config/legal.ts, backupRetention) */
export const KEEP_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const BACKUP_NAME = /^baito-backup_([a-z0-9.-]+)_(\d+)_([\w.-]+)_(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z\.dump$/;
/** Ending of a file that is still being written, or was left by a run that was cut off */
export const UNFINISHED = ".part";
/** Folders that macOS or a cloud service can copy to other computers */
const SYNCED_FOLDERS = ["Desktop", "Documents", "Library/Mobile Documents", "Library/CloudStorage", "Dropbox"];

/** The database an address opens, written the same way however this computer is called in it */
function sourceOf(url: string | undefined) {
  const { local, database } = databaseTarget(url);
  const { hostname, port } = new URL(url!);
  return { host: local ? "localhost" : hostname.toLowerCase(), port: port || "5432", database };
}

/** The name tells where the backup is from and when it was made, so both survive copying the file */
export function backupName(url: string | undefined, now: Date): string {
  const { host, port, database } = sourceOf(url);
  const time = now.toISOString().replace(/\.\d+Z$/, "Z").replace(/[-:]/g, "");
  return `baito-backup_${host}_${port}_${database}_${time}.dump`;
}

/** Null for a file that is not one of our backups */
export function readBackupName(name: string): { host: string; port: string; database: string; madeAt: Date } | null {
  const match = BACKUP_NAME.exec(name);
  if (!match) return null;
  const [, host, port, database, year, month, day, hour, minute, second] = match;
  const madeAt = new Date(`${year}-${month}-${day}T${hour}:${minute}:${second}Z`);
  return Number.isNaN(madeAt.getTime()) ? null : { host, port, database, madeAt };
}

export function isSourceOf(name: string, url: string): boolean {
  const backup = readBackupName(name);
  const source = sourceOf(url);
  return backup?.host === source.host && backup.port === source.port && backup.database === source.database;
}

/** Our own files in the folder, unfinished ones too, with the time in their names */
function ownFiles(folder: string) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const backup = readBackupName(entry.name.endsWith(UNFINISHED) ? entry.name.slice(0, -UNFINISHED.length) : entry.name);
    return backup && entry.isFile() ? [{ name: entry.name, madeAt: backup.madeAt }] : [];
  });
}

/** Deletes our own files older than KEEP_DAYS and nothing else. Returns their names. */
export function removeOldBackups(folder: string, now: Date): string[] {
  const old = ownFiles(folder).filter(({ madeAt }) => now.getTime() - madeAt.getTime() > KEEP_DAYS * DAY_MS);
  for (const { name } of old) unlinkSync(join(folder, name));
  return old.map(({ name }) => name);
}

/** When the oldest file reaches the limit: this script must run again by then. Null in an empty folder */
export function nextRemoval(folder: string): Date | null {
  const times = ownFiles(folder).map(({ madeAt }) => madeAt.getTime());
  return times.length > 0 ? new Date(Math.min(...times) + KEEP_DAYS * DAY_MS) : null;
}

const isInside = (path: string, folder: string) => path === folder || path.startsWith(`${folder}/`);

function insideRepository(path: string): boolean {
  for (let folder = path; ; folder = dirname(folder)) {
    if (existsSync(join(folder, ".git"))) return true;
    if (folder === dirname(folder)) return false;
  }
}

/** Opens or creates the folder of the backups. Throws when others could read it or it could be published or synced. */
export function openBackupFolder(wanted = process.env.BAITO_BACKUP_DIR, home = homedir()): string {
  const path = wanted || join(home, "BaitoBackups");
  if (!isAbsolute(path)) throw new Error("BAITO_BACKUP_DIR must be a full path, starting with /.");
  // Checked before it is created, on the real place of the nearest folder that exists
  let existing = path;
  while (!existsSync(existing)) existing = dirname(existing);
  const real = join(realpathSync(existing), path.slice(existing.length));
  if (insideRepository(real)) throw new Error(`${path} is inside a Git repository. Backups hold personal data: keep them outside.`);
  const synced = SYNCED_FOLDERS.find((name) => isInside(real.toLowerCase(), join(realpathSync(home), name).toLowerCase()));
  if (synced) throw new Error(`${path} is in ${synced}, which can be copied to a cloud. Choose another folder.`);

  if (existing !== path) mkdirSync(path, { recursive: true, mode: 0o700 });
  const folder = lstatSync(real);
  if (!folder.isDirectory()) throw new Error(`${path} is not a folder.`);
  if (folder.uid !== process.getuid?.() || (folder.mode & 0o077) !== 0) {
    throw new Error(`Other people on this computer can open ${path}. Choose an own folder for the backups, or run: chmod 700 "${path}"`);
  }
  return real;
}
