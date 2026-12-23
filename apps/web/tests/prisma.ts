import "dotenv/config";
import { execFileSync } from "node:child_process";
import { assertTestDatabase } from "./test-database";

/** Runs a Prisma command, only ever against the test database. */
export function prisma(...args: string[]) {
  const env = { ...process.env, DATABASE_URL: assertTestDatabase(process.env.DATABASE_URL) };
  execFileSync("npx", ["prisma", ...args], { env, stdio: ["ignore", "ignore", "inherit"] });
}
