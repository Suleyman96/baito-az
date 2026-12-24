import { passwordProblem } from "@baito/contracts/validation-rules";
import type { PrismaClient } from "../src/generated/prisma/client";
import { databaseTarget } from "../scripts/database-target";

// The seed deletes every user, job and application. On a developer's computer it just runs; for any other
// database it must be told exactly which one, and gets its own password for the demo accounts.

/** Listed in the README, so only for a database on this computer */
const LOCAL_PASSWORD = "demo1234";
const MIN_REMOTE_PASSWORD_LENGTH = 12;
export const DEMO_EMAIL_ENDING = "@baito.test";

type Env = Record<string, string | undefined>;
export type SeedPlan = { password: string; remote: boolean };

/** Whether the seed may run with these settings, and the demo accounts' password. Throws when it may not. */
export function planSeed(env: Env): SeedPlan {
  const refuse = (reason: string) => new Error(`Refusing to seed: ${reason}`);
  const target = databaseTarget(env.DATABASE_URL);
  // A production server can have its database on the same computer
  if (target.local && env.NODE_ENV !== "production") return { password: LOCAL_PASSWORD, remote: false };

  if (env.SEED_REMOTE_DB !== target.name) {
    throw refuse(`it would delete everything in ${target.name}. Only for a test site: set SEED_REMOTE_DB to exactly that name (docs/deploy.md).`);
  }
  const password = env.DEMO_PASSWORD ?? "";
  if (password.length < MIN_REMOTE_PASSWORD_LENGTH || passwordProblem(password) || password.includes(LOCAL_PASSWORD)) {
    throw refuse(`set DEMO_PASSWORD to a new password of at least ${MIN_REMOTE_PASSWORD_LENGTH} characters, with letters and digits.`);
  }
  return { password, remote: true };
}

/** Throws when someone other than the demo people has an account: then it is not a database to empty. */
export async function assertOnlyDemoAccounts(db: Pick<PrismaClient, "user">) {
  const others = await db.user.count({ where: { OR: [{ email: null }, { NOT: { email: { endsWith: DEMO_EMAIL_ENDING } } }] } });
  if (others > 0) throw new Error(`Refusing to seed: the database has ${others} account(s) that are not demo accounts.`);
}
