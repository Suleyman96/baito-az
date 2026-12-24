import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import type { Prisma, Role } from "@/generated/prisma/client";
import { companyNameKey } from "@/lib/company-name";
import { db } from "@/lib/db";

// Every test makes its own people and jobs, so tests never depend on each other or on the demo data

export const PASSWORD = "integration1234";
const passwordHash = bcrypt.hashSync(PASSWORD, 4);
const created: string[] = [];

async function createUser(role: Role) {
  const user = await db.user.create({ data: { role, name: "Test Person", email: `${randomUUID()}@integration.test`, passwordHash } });
  created.push(user.id);
  return { ...user, email: user.email! };
}

export const createSeeker = () => createUser("SEEKER");
export const createAdmin = () => createUser("ADMIN");

export async function createEmployer({ privatePerson = false } = {}) {
  const user = await createUser("EMPLOYER");
  const name = privatePerson ? user.name : `Company ${randomUUID()}`;
  const company = await db.company.create({ data: { name, nameKey: privatePerson ? null : companyNameKey(name), ownerId: user.id } });
  return { ...user, companyId: company.id };
}

/** A category and a place, as ids. */
export async function categoryAndPlace() {
  // Not an upsert: test files run side by side, and two upserts at once can collide
  await db.category.createMany({ data: { slug: "other" }, skipDuplicates: true });
  const [category, location] = await Promise.all([
    db.category.findUniqueOrThrow({ where: { slug: "other" } }),
    db.location.findFirstOrThrow({ where: { code: { not: null } }, orderBy: { id: "asc" } }),
  ]);
  return { categoryId: category.id, locationId: location.id };
}

/** A published part-time job, unless told otherwise. */
export async function createJob(employer: { companyId: string }, data: Partial<Prisma.JobUncheckedCreateInput> = {}) {
  return db.job.create({
    data: {
      title: `Job ${randomUUID()}`,
      description: "Made by an integration test",
      employmentType: "PART_TIME",
      status: "ACTIVE",
      publishedAt: new Date(),
      // A one-day job is listed until its work starts
      expiresAt: (data.employmentType === "ONE_DAY" && data.workStart) || new Date(Date.now() + 24 * 60 * 60 * 1000),
      companyId: employer.companyId,
      ...(await categoryAndPlace()),
      ...data,
    },
  });
}

export const pdf = (text: string) => new TextEncoder().encode(`%PDF-1.4\n${text}`);

/** The seeker's current CV. */
export async function createResume(owner: { id: string }, text = "My CV") {
  const data = pdf(text);
  const resume = await db.resume.create({ data: { ownerId: owner.id, data, mimeType: "application/pdf", fileName: "cv.pdf", size: data.byteLength } });
  await db.user.update({ where: { id: owner.id }, data: { resumeId: resume.id } });
  return resume;
}

export function createApplication(job: { id: string }, seeker: { id: string }, data: Partial<Prisma.ApplicationUncheckedCreateInput> = {}) {
  return db.application.create({ data: { jobId: job.id, userId: seeker.id, ...data } });
}

export const jobNow = (job: { id: string }) => db.job.findUniqueOrThrow({ where: { id: job.id } });
export const applicationStatus = async (application: { id: string }) => (await db.application.findUniqueOrThrow({ where: { id: application.id } })).status;

/** Their companies, jobs, applications and CVs go with them. */
export async function deleteTestUsers() {
  const ids = created.splice(0);
  // Reports outlive the people in them
  await db.report.deleteMany({ where: { reporterId: { in: ids } } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
  await db.$disconnect();
}
