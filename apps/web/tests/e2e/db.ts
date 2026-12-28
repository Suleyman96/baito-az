import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { Pool } from "pg";
import { assertTestDatabase } from "../test-database";
import { testWhatsApp } from "../whatsapp-env";
import { newPerson, randomLetters } from "./helpers";

// For what the site itself cannot bring about in a test, such as a job whose time ran out.
// Plain SQL: Playwright cannot load the generated Prisma client, which is an ES module

const pool = new Pool({ connectionString: assertTestDatabase(process.env.DATABASE_URL), max: 2, allowExitOnIdle: true });

/** Adds a row and returns its id. The table and column names come from the tests themselves. Times are saved as UTC, like Prisma does. */
export async function insert(table: string, row: Record<string, unknown>) {
  const id = randomUUID();
  const entries = Object.entries<unknown>({ id, ...row });
  const names = entries.map(([name]) => `"${name}"`).join(", ");
  const places = entries.map((_, i) => `$${i + 1}`).join(", ");
  await pool.query(`INSERT INTO "${table}" (${names}) VALUES (${places})`, entries.map(([, value]) => (value instanceof Date ? value.toISOString() : value)));
  return id;
}

/** Someone who can log in, with nothing of their own yet. Employers get a company. */
export async function createUser(role: "SEEKER" | "EMPLOYER", data: Record<string, unknown> = {}) {
  const person = newPerson();
  const { name, email, password } = person;
  const id = await insert("User", { name, email, role, passwordHash: await bcrypt.hash(password, 4), updatedAt: new Date(), ...data });
  const companyId = role === "EMPLOYER" ? await insert("Company", { name: `Company ${name}`, ownerId: id }) : undefined;
  return { ...person, id, companyId };
}

/** The demo employers post more jobs in a test run than anyone may in a day. Those of useUpLimit stay used up */
export async function forgetPostedJobs() {
  await pool.query(`DELETE FROM "RateLimit" WHERE "key" LIKE 'jobDay:%' AND "count" < 1000`);
}

export async function placeIn(district: string, name: string) {
  const { rows } = await pool.query(`SELECT l.id FROM "Location" l JOIN "District" d ON d.id = l."districtId" WHERE d.slug = $1 AND l.name = $2`, [district, name]);
  return rows[0] as { id: number };
}

/** A published part-time job of this employer with a month left, unless told otherwise. */
export async function createJob(employer: { companyId?: string }, data: Record<string, unknown> = {}) {
  const { rows } = await pool.query(
    `SELECT (SELECT id FROM "Category" ORDER BY id LIMIT 1) AS "categoryId", (SELECT id FROM "Location" ORDER BY id LIMIT 1) AS "locationId"`,
  );
  const now = new Date();
  // Below the demo jobs in every list: enough new ones would push those off the first page, where other tests look for them
  const createdAt = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000);
  const title = `Helper ${randomLetters()}`;
  const id = await insert("Job", {
    ...rows[0],
    title,
    description: "Help for a few hours a week.",
    employmentType: "PART_TIME",
    status: "ACTIVE",
    createdAt,
    publishedAt: now,
    updatedAt: now,
    expiresAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
    companyId: employer.companyId,
    ...data,
  });
  return { id, title };
}

/** As if this person had already done this as often as is allowed today (src/server/services/rate-limit.ts) */
export async function useUpLimit(name: "jobDay" | "applicationDay", user: { id: string }) {
  const key = `${name}:${createHash("sha256").update(user.id).digest("hex")}`;
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  await pool.query(`INSERT INTO "RateLimit" ("key", "count", "resetAt") VALUES ($1, 1000, $2)`, [key, tomorrow]);
}

export async function unreadNotifications(user: { id: string }) {
  const { rows } = await pool.query(`SELECT count(*)::int AS count FROM "Notification" WHERE "userId" = $1 AND "readAt" IS NULL`, [user.id]);
  return rows[0].count as number;
}

/** The address of a password reset link as in the email, which the tests never send. It ends in so many minutes, or ended so many ago */
export async function resetLink(user: { id: string; email: string }, minutes: number) {
  const token = randomBytes(32).toString("base64url");
  await pool.query(`INSERT INTO "PasswordResetToken" ("id", "userId", "email", "expiresAt") VALUES ($1, $2, $3, $4)`, [
    createHash("sha256").update(token).digest("hex"),
    user.id,
    user.email,
    new Date(Date.now() + minutes * 60 * 1000).toISOString(),
  ]);
  return `/en/reset-password?token=${token}`;
}

/** The code as WhatsApp would bring it to this number, which the tests never use (src/lib/phone-code.ts) */
export async function phoneCode(user: { id?: string }, phone: string) {
  const id = user.id ?? (await pool.query(`SELECT "id" FROM "User" WHERE "phone" = $1 OR "whatsappPhone" = $1`, [phone])).rows[0].id;
  const code = String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0");
  const hash = createHmac("sha256", testWhatsApp.WHATSAPP_APP_SECRET).update(`${id}:${phone}:${code}`).digest("hex");
  await pool.query(`INSERT INTO "PhoneCode" ("userId", "phone", "codeHash", "expiresAt") VALUES ($1, $2, $3, $4)`, [id, phone, hash, new Date(Date.now() + 10 * 60 * 1000).toISOString()]);
  return code;
}
