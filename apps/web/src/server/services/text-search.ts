import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { fold, FOLDED_LETTERS, FOLDED_PAIRS } from "@/lib/fold";

// Finds texts however they are typed, with or without ə, ı, ş, ç, ğ, ö, ü. Prisma cannot compare like that, so these
// queries give the ids for it. They read every row of their own short condition: fine for the thousands this site has

/** fold() of src/lib/fold.ts in SQL */
const folded = (column: Prisma.Sql) =>
  FOLDED_PAIRS.reduce((sql, [pair, letter]) => Prisma.sql`replace(${sql}, ${pair}, ${letter})`, Prisma.sql`lower(translate(${column}, ${FOLDED_LETTERS.from}, ${FOLDED_LETTERS.to}))`);

/** Any of these columns has the text; an empty column has not. Not LIKE, so that % and _ are plain characters */
const has = (text: string, columns: Prisma.Sql[]) => Prisma.join(columns.map((column) => Prisma.sql`strpos(${folded(column)}, ${fold(text)}) > 0`), " OR ");

const ids = (rows: { id: string }[]) => rows.map(({ id }) => id);

/** Published jobs with the text in their title, description, company or place. Whether they are still listed is for the caller. */
export const jobsMentioning = async (text: string) =>
  ids(await db.$queryRaw`
    SELECT j."id" FROM "Job" j JOIN "Company" c ON c."id" = j."companyId" JOIN "Location" l ON l."id" = j."locationId"
    WHERE j."status" = 'ACTIVE' AND (${has(text, [Prisma.sql`j."title"`, Prisma.sql`j."description"`, Prisma.sql`c."name"`, Prisma.sql`l."name"`])})`);

/** People of the directory with the text in their name. Whether they are still in it is for the caller. */
export const workersNamed = async (text: string) =>
  ids(await db.$queryRaw`
    SELECT u."id" FROM "User" u JOIN "WorkerProfile" p ON p."userId" = u."id"
    WHERE p."visible" AND (${has(text, [Prisma.sql`u."name"`])})`);

/** For admins: jobs of any status by title, company or employer */
export const adminJobsNamed = async (text: string) =>
  ids(await db.$queryRaw`
    SELECT j."id" FROM "Job" j JOIN "Company" c ON c."id" = j."companyId" JOIN "User" u ON u."id" = c."ownerId"
    WHERE ${has(text, [Prisma.sql`j."title"`, Prisma.sql`c."name"`, Prisma.sql`u."name"`])}`);

/** For admins: anyone by name, email or company */
export const usersNamed = async (text: string) =>
  ids(await db.$queryRaw`
    SELECT u."id" FROM "User" u LEFT JOIN "Company" c ON c."ownerId" = u."id"
    WHERE ${has(text, [Prisma.sql`u."name"`, Prisma.sql`u."email"`, Prisma.sql`c."name"`])}`);
