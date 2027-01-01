import "server-only";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { MAX_JOBS_PER_DAY } from "@/lib/validation-rules";
import type { Failure } from "./result";

const MINUTE = 60;
const HOUR = 60 * MINUTE;

/**
 * How many requests are allowed in one window. An account is the normalized email or phone as typed, whether or
 * not it is registered, so a refusal does not tell which accounts exist. The limits per IP are generous because
 * many phones share one address of their mobile operator.
 */
export const LIMITS = {
  /** Failed logins: a correct password gives the attempt back */
  loginAccount: { max: 10, seconds: 15 * MINUTE },
  loginIp: { max: 100, seconds: 15 * MINUTE },
  registerAccount: { max: 10, seconds: HOUR },
  registerIp: { max: 30, seconds: HOUR },
  resetAccount: { max: 5, seconds: HOUR },
  resetIp: { max: 30, seconds: HOUR },
  /** Wrong current passwords of a logged-in user, by user id: a right one starts the count over */
  currentPassword: { max: 10, seconds: 15 * MINUTE },
  /** New emails and phones of a logged-in user, by user id: a refusal tells that one is registered */
  contactChange: { max: 10, seconds: HOUR },
  /** Applying again after withdrawing, by application id: each time the employer gets a message */
  applyAgain: { max: 5, seconds: 24 * HOUR },
  /** New applications by one user, by user id, also for applying again */
  applicationDay: { max: 30, seconds: 24 * HOUR },
  /** New jobs of one employer, by user id: each one waits for an admin to read it */
  jobDay: { max: MAX_JOBS_PER_DAY, seconds: 24 * HOUR },
  /** Reports by one user, by user id: enough for a bad day, too few to flood the admins */
  reportHour: { max: 10, seconds: HOUR },
  reportDay: { max: 30, seconds: 24 * HOUR },
  /** Emails to the admins about waiting jobs and reports, for the whole site */
  adminEmail: { max: 1, seconds: HOUR },
  /** Messages of one user, by user id: no person writes this fast, only a program does */
  messageMinute: { max: 60, seconds: MINUTE },
  /** Emails about unread messages: for one side of a conversation, and for one person whoever writes */
  messageEmailHour: { max: 1, seconds: HOUR },
  messageEmailDay: { max: 5, seconds: 24 * HOUR },
  /** Codes sent to one phone over WhatsApp, by its number: each is a message of ours */
  phoneCodeHour: { max: 5, seconds: HOUR },
  phoneCodeDay: { max: 10, seconds: 24 * HOUR },
  /** Codes typed on the site. Each code has its own, smaller limit too */
  phoneCodeIp: { max: 30, seconds: HOUR },
  /** WhatsApp can report one message several times, by message id */
  whatsappMessage: { max: 1, seconds: 24 * HOUR },
  /** All our WhatsApp answers, by calendar month: the first 1,000 a month are free, and we never go beyond them */
  whatsappMonth: { max: 900, seconds: 32 * 24 * HOUR },
  /** Those to numbers from abroad: whoever floods us from there leaves the rest to people here */
  whatsappAbroad: { max: 300, seconds: 32 * 24 * HOUR },
  /** Files a user sends, by user id, used or not */
  uploadHour: { max: 60, seconds: HOUR },
  uploadDay: { max: 150, seconds: 24 * HOUR },
  /** Opening one sent file, by upload id: drawing a large picture anew takes seconds and much memory */
  completeUpload: { max: 5, seconds: HOUR },
} as const;
export type LimitName = keyof typeof LIMITS;

/** Expired rows removed at once, so cleaning up never holds a request for long */
const CLEANUP_BATCH = 500;

/** What is stored for one counted account or IP address: never the value itself */
export const limitKey = (name: LimitName, value: string) => `${name}:${createHash("sha256").update(value).digest("hex")}`;

/**
 * Counts one request and says whether it is still allowed. Counting and checking are one statement, so
 * parallel requests cannot all slip through. The database's clock is used, the same for every instance.
 */
async function hit(name: LimitName, value: string): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const { max, seconds } = LIMITS[name];
  const [row] = await db.$queryRaw<{ count: number; wait: number }[]>`
    INSERT INTO "RateLimit" AS r ("key", "count", "resetAt")
    VALUES (${limitKey(name, value)}, 1, (now() AT TIME ZONE 'UTC') + ${seconds}::int * interval '1 second')
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN r."resetAt" <= (now() AT TIME ZONE 'UTC') THEN 1 ELSE r."count" + 1 END,
      "resetAt" = CASE WHEN r."resetAt" <= (now() AT TIME ZONE 'UTC') THEN EXCLUDED."resetAt" ELSE r."resetAt" END
    RETURNING r."count", ceil(extract(epoch FROM r."resetAt" - (now() AT TIME ZONE 'UTC')))::int AS wait`;
  if (row.count === 1) await removeExpired();
  return { allowed: row.count <= max, retryAfterSeconds: Math.max(1, row.wait) };
}

/** Runs whenever a new window starts, so the table stays as small as the current traffic */
async function removeExpired() {
  await db.$executeRaw`
    DELETE FROM "RateLimit" WHERE "key" IN (
      SELECT "key" FROM "RateLimit" WHERE "resetAt" < (now() AT TIME ZONE 'UTC') LIMIT ${CLEANUP_BATCH} FOR UPDATE SKIP LOCKED
    )`;
}

/**
 * Counts the request for each [limit, value] in turn, stopping at the first one that is used up: an address
 * that is refused can then not use up someone else's account limit. null values are skipped.
 */
export async function checkLimits<Key extends "tooManyAttempts" | "tooManyRequests">(
  checks: [LimitName, string | null | undefined][],
  key: Key,
): Promise<Failure<Key> | null> {
  for (const [name, value] of checks) {
    if (!value) continue;
    const { allowed, retryAfterSeconds } = await hit(name, value);
    if (!allowed) return { ok: false, code: "RATE_LIMITED", fields: { form: key } as Failure<Key>["fields"], retryAfterSeconds };
  }
  return null;
}

/** Starts the count over */
export async function clearLimit(name: LimitName, value: string) {
  await db.rateLimit.deleteMany({ where: { key: limitKey(name, value) } });
}

/** Takes back one counted request */
export async function giveBack(name: LimitName, value: string | null) {
  if (value) await db.rateLimit.updateMany({ where: { key: limitKey(name, value), count: { gt: 0 } }, data: { count: { decrement: 1 } } });
}
