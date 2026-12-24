import bcrypt from "bcryptjs";
import { EMAIL, passwordProblem } from "@baito/contracts/validation-rules";
import { DEMO_EMAIL_ENDING } from "../prisma/seed-guard";
import { site } from "../src/config/site";
import type { PrismaClient } from "../src/generated/prisma/client";

// What a new site needs besides its tables: the categories and the first admin. Nothing here deletes or
// changes a row, so it can be repeated. Used by setup-production.ts

const MIN_ADMIN_PASSWORD_LENGTH = 12;

type Db = Pick<PrismaClient, "user" | "category">;

/** Demo accounts do not belong on a real site. */
export async function assertNoDemoAccounts(db: Db) {
  if ((await db.user.count({ where: { email: { endsWith: DEMO_EMAIL_ENDING } } })) > 0) {
    throw new Error("This database has demo accounts. Use a new, empty database for the real site.");
  }
}

/** Adds the categories that are missing and tells how many those were. */
export async function addCategories(db: Db): Promise<number> {
  const { count } = await db.category.createMany({ data: site.categories.map((slug) => ({ slug })), skipDuplicates: true });
  return count;
}

export const hasAdmin = async (db: Db) => (await db.user.count({ where: { role: "ADMIN", deletedAt: null } })) > 0;

/** The email as accounts store it. Throws when it is not one. */
export function adminEmail(value: string | undefined): string {
  const email = (value ?? "").trim().toLowerCase();
  if (!EMAIL.test(email)) throw new Error("Set ADMIN_EMAIL to the first admin's email address.");
  return email;
}

export function checkAdminPassword(password: string) {
  if (password.length < MIN_ADMIN_PASSWORD_LENGTH || passwordProblem(password)) {
    throw new Error(`The password needs at least ${MIN_ADMIN_PASSWORD_LENGTH} characters, with letters and digits (72 bytes at most).`);
  }
}

/** Creates the admin. An existing account is never turned into one. */
export async function createFirstAdmin(db: Db, email: string, password: string) {
  checkAdminPassword(password);
  if (await hasAdmin(db)) throw new Error("The site already has an admin.");
  if (await db.user.findUnique({ where: { email }, select: { id: true } })) {
    throw new Error("This email already has an account. Use another one for the admin.");
  }
  await db.user.create({ data: { email, name: "Admin", role: "ADMIN", passwordHash: await bcrypt.hash(password, 10) } });
}
