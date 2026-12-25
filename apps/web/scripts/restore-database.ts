import { lstatSync } from "node:fs";
import { basename, isAbsolute, join } from "node:path";
import { ask } from "./ask";
import { isSourceOf, openBackupFolder, readBackupName } from "./backup-files";
import { databaseTarget } from "./database-target";
import { assertToolsNotOlder, checkDump, connectionEnv, query, run, serverMajor } from "./postgres-tools";

// npm run db:restore -- NAME puts a backup into an EMPTY database, all of it or nothing. It never deletes or replaces
// anything, and refuses the database the backup is from. How to use it: docs/deploy.md, "Backups"

const SYSTEM_SCHEMAS = "nspname LIKE 'pg\\_%' OR nspname = 'information_schema'";
/** Everything somebody made in the database: tables, types, functions, schemas, large objects. Not what extensions brought */
const COUNT_OBJECTS = `
  WITH own AS (SELECT oid, nspname FROM pg_namespace WHERE NOT (${SYSTEM_SCHEMAS})),
  things AS (
    SELECT oid, 'pg_class'::regclass AS kind FROM pg_class WHERE relnamespace IN (SELECT oid FROM own)
    UNION ALL SELECT oid, 'pg_type'::regclass FROM pg_type WHERE typnamespace IN (SELECT oid FROM own)
    UNION ALL SELECT oid, 'pg_proc'::regclass FROM pg_proc WHERE pronamespace IN (SELECT oid FROM own)
    UNION ALL SELECT oid, 'pg_namespace'::regclass FROM own WHERE nspname <> 'public'
    UNION ALL SELECT oid, 'pg_largeobject'::regclass FROM pg_largeobject_metadata
  )
  SELECT count(*) FROM things WHERE NOT EXISTS (
    SELECT FROM pg_depend d WHERE d.classid = things.kind AND d.objid = things.oid AND d.deptype = 'e')`;

function backupFile(argument: string | undefined): string {
  if (!argument) throw new Error("Name the backup: npm run db:restore -- baito-backup_….dump");
  const file = isAbsolute(argument) ? argument : join(openBackupFolder(), argument);
  // The name says which database it is from, which must not be the target
  if (!readBackupName(basename(file))) throw new Error("This is not the name of a backup made by db:backup. Do not rename backups.");
  if (!lstatSync(file, { throwIfNoEntry: false })?.isFile()) throw new Error(`There is no such file: ${file}`);
  return file;
}

async function main() {
  const file = backupFile(process.argv[2]);
  if (!process.stdin.isTTY) throw new Error("Run this in a terminal: it asks questions.");
  const from = checkDump(file);

  // Always asked, never taken from DATABASE_URL: that can be the real site's
  const url = (await ask("Paste the direct address of the NEW, EMPTY database and press Enter (nothing is shown): ", { hidden: true })).trim();
  const target = databaseTarget(url);
  if (isSourceOf(basename(file), url)) throw new Error("The backup is from this database. Restore it into a new, empty one.");
  const env = connectionEnv(url, process.env);

  const server = serverMajor(env);
  assertToolsNotOlder(server);
  if (server < from) throw new Error(`The backup is from PostgreSQL ${from}, but this database is ${server}. Create one with version ${from}.`);
  const assertEmpty = () => {
    if (query(COUNT_OBJECTS, env) !== "0") throw new Error(`${target.name} is not empty. Create a new database for the backup.`);
  };
  assertEmpty();

  console.log(`Empty database: ${target.name}`);
  if ((await ask("Type the database's name (the part after the /) to go on: ")).trim() !== target.database) throw new Error("Not the same name.");
  // Again, because the question can wait for hours
  assertEmpty();
  // One transaction: after any error the database is as empty as before
  run("pg_restore", ["--single-transaction", "--exit-on-error", "--no-owner", "--no-privileges", "--no-password", `--dbname=${target.database}`, file], env);

  const [users, jobs] = query(`SELECT (SELECT count(*) FROM "User"), (SELECT count(*) FROM "Job")`, env).split("|");
  console.log(`Restored into ${target.name}. Accounts: ${users}. Jobs: ${jobs}.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  console.error("Nothing was restored.");
  process.exitCode = 1;
});
