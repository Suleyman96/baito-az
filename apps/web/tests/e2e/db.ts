import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { Pool } from "pg";
import { assertTestDatabase } from "../test-database";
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
export async function createUser(role: "SEEKER" | "EMPLOYER") {
  const person = newPerson();
  const { name, email, password } = person;
  const id = await insert("User", { name, email, role, passwordHash: await bcrypt.hash(password, 4), updatedAt: new Date() });
  const companyId = role === "EMPLOYER" ? await insert("Company", { name: `Company ${name}`, ownerId: id }) : undefined;
  return { ...person, id, companyId };
}

/** A published part-time job of this employer with a month left, unless told otherwise. */
export async function createJob(employer: { companyId?: string }, data: Record<string, unknown> = {}) {
  const { rows } = await pool.query(
    `SELECT (SELECT id FROM "Category" ORDER BY id LIMIT 1) AS "categoryId", (SELECT id FROM "Location" ORDER BY id LIMIT 1) AS "locationId"`,
  );
  const now = new Date();
  const title = `Helper ${randomLetters()}`;
  const id = await insert("Job", {
    ...rows[0],
    title,
    description: "Help for a few hours a week.",
    employmentType: "PART_TIME",
    status: "ACTIVE",
    publishedAt: now,
    updatedAt: now,
    expiresAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
    companyId: employer.companyId,
    ...data,
  });
  return { id, title };
}

export async function unreadNotifications(user: { id: string }) {
  const { rows } = await pool.query(`SELECT count(*)::int AS count FROM "Notification" WHERE "userId" = $1 AND "readAt" IS NULL`, [user.id]);
  return rows[0].count as number;
}
