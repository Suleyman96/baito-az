import { spawnSync } from "node:child_process";
import { existsSync, renameSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { ask } from "./ask";
import { backupName, KEEP_DAYS, nextRemoval, openBackupFolder, removeOldBackups, UNFINISHED } from "./backup-files";
import { databaseTarget } from "./database-target";
import { assertToolsNotOlder, checkDump, connectionEnv, run, serverMajor } from "./postgres-tools";

// npm run db:backup saves the whole database in a private folder and deletes our own backups older than KEEP_DAYS.
// Asks for the address without showing it, unless DATABASE_URL is set. Reads no .env, so that a developer's own
// database is never taken for the real one. How to use it: docs/deploy.md, "Backups"

/** Time Machine would keep copies for longer than we promise */
function keepOutOfTimeMachine(folder: string) {
  if (process.platform !== "darwin") return;
  spawnSync("tmutil", ["addexclusion", folder], { stdio: "ignore" });
  const answer = spawnSync("tmutil", ["isexcluded", folder], { encoding: "utf8" }).stdout ?? "";
  if (!answer.includes("[Excluded]")) {
    console.warn(`Warning: exclude ${folder} from Time Machine yourself, or it keeps copies for longer than ${KEEP_DAYS} days.`);
  }
}

async function address() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  if (!process.stdin.isTTY) throw new Error("DATABASE_URL is not set.");
  return (await ask("Paste the direct address of the database and press Enter (nothing is shown): ", { hidden: true })).trim();
}

async function main() {
  // Everything created from here on is readable by this user only
  process.umask(0o077);
  // Ctrl+C stops the running program; the unfinished file is then deleted below
  process.on("SIGINT", () => {});

  const folder = openBackupFolder();
  keepOutOfTimeMachine(folder);
  // First, because the promise about old backups also holds on a day when a new one fails
  for (const name of removeOldBackups(folder, new Date())) console.log(`Deleted, older than ${KEEP_DAYS} days: ${name}`);

  const url = await address();
  const env = connectionEnv(url, process.env);
  console.log(`Database: ${databaseTarget(url).name}`);
  assertToolsNotOlder(serverMajor(env));

  const file = join(folder, backupName(url, new Date()));
  const unfinished = file + UNFINISHED;
  if (existsSync(file) || existsSync(unfinished)) throw new Error("Another backup is being made right now.");
  try {
    // The time limit: never wait behind a running migration and hold up the site
    run("pg_dump", ["--format=custom", "--no-password", "--lock-wait-timeout=60s", `--file=${unfinished}`], env);
    checkDump(unfinished);
    renameSync(unfinished, file);
  } finally {
    rmSync(unfinished, { force: true });
  }
  console.log(`Saved and checked: ${file} (${Math.ceil(statSync(file).size / 1024)} KB)`);
  console.log("It does not hold photos and CVs: those are in the file store.");
  console.log(`Run this again by ${nextRemoval(folder)?.toISOString().slice(0, 10)} at the latest: old backups are deleted only when it runs.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  console.error("No backup was made.");
  process.exitCode = 1;
});
