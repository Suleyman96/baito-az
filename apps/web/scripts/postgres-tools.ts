import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { databaseTarget } from "./database-target";

// Runs PostgreSQL's own programs. The address reaches them in their environment, never as an argument: arguments are
// visible to everyone on the computer.

const POSTGRES_APP = "/Applications/Postgres.app/Contents/Versions/latest/bin";
const MAC_CERTIFICATES = "/etc/ssl/cert.pem";

type Env = Record<string, string | undefined>;
type Tool = "pg_dump" | "pg_restore" | "psql";

/** The settings that open the database of this address, instead of any that were there before. */
export function connectionEnv(url: string, base: Env): Env {
  const { local, database } = databaseTarget(url);
  const { hostname, port, username, password } = new URL(url);
  if (hostname.split(".")[0].endsWith("-pooler")) {
    throw new Error("This is the pooled address. Copy the direct one: in Neon, Connect → turn off Connection pooling.");
  }
  const env: Env = Object.fromEntries(Object.entries(base).filter(([name]) => !name.startsWith("PG") && name !== "DATABASE_URL"));
  env.PGHOST = hostname.replace(/^\[|\]$/g, "");
  env.PGPORT = port || "5432";
  env.PGDATABASE = database;
  env.PGCONNECT_TIMEOUT = "30";
  try {
    if (username) env.PGUSER = decodeURIComponent(username);
    if (password) env.PGPASSWORD = decodeURIComponent(password);
  } catch {
    throw new Error("The user or password in the address is not written correctly.");
  }
  if (!local) {
    // Encrypted, and only to a server that proves its name
    env.PGSSLMODE = "verify-full";
    env.PGSSLROOTCERT = existsSync(MAC_CERTIFICATES) ? MAC_CERTIFICATES : "system";
  }
  return env;
}

/** Runs one program and returns what it wrote. Its error messages go to the terminal; they never hold the password. */
export function run(tool: Tool, args: string[], env: Env): string {
  const path = existsSync(POSTGRES_APP) ? `${POSTGRES_APP}/${tool}` : tool;
  const result = spawnSync(path, args, { env: env as NodeJS.ProcessEnv, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], maxBuffer: 64 * 1024 * 1024 });
  if (result.error) throw new Error(`${tool} could not run. Is Postgres.app installed?`);
  if (result.status !== 0) throw new Error(`${tool} failed${result.signal ? " or was stopped" : ""}.`);
  return result.stdout;
}

/** One question to the database, without the user's own psql settings. */
export const query = (sql: string, env: Env) => run("psql", ["-X", "-w", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-c", sql], env).trim();

export const serverMajor = (env: Env) => Math.floor(Number(query("SHOW server_version_num", env)) / 10_000);

/** pg_dump cannot read a server newer than itself. */
export function assertToolsNotOlder(server: number) {
  const tools = Number(/(\d+)/.exec(run("pg_dump", ["--version"], process.env))?.[1]);
  if (!(tools >= server)) throw new Error(`The database is PostgreSQL ${server}, but the programs on this computer are ${tools}. Update Postgres.app first.`);
}

/** Reads the whole file, so a cut or damaged one is found. Returns the major version of the server it is from. */
export function checkDump(file: string): number {
  const contents = run("pg_restore", ["--list", file], process.env);
  for (const table of ["User", "Job", "_prisma_migrations"]) {
    if (!contents.includes(` TABLE DATA public ${table} `)) throw new Error(`The backup has no table "${table}": this is not Baito's database.`);
  }
  run("pg_restore", ["--file=/dev/null", file], process.env);
  const major = Number(/Dumped from database version: (\d+)/.exec(contents)?.[1]);
  if (!major) throw new Error("The backup does not say which PostgreSQL version it is from.");
  return major;
}
