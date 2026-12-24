import { archiveExpiredJobs, sendArchiveEmails } from "@/lib/job-archive";
import { isScheduler, notTheScheduler } from "@/server/api/cron";
import { sendPush } from "@/server/services/push";

// Archiving can take a while with many jobs and emails
export const maxDuration = 60;

/**
 * The scheduled archive run (vercel.json → crons): archives jobs whose listing period ended and emails
 * their employers, retrying failed emails. Listings already hide such jobs at their end time; this makes
 * it final, notifies the employer and sends the email.
 */
export async function GET(request: Request) {
  if (!isScheduler(request)) return notTheScheduler();
  const now = new Date();
  const archived = await archiveExpiredJobs(now);
  await sendPush({ type: "JOB_ARCHIVED" });
  const emails = await sendArchiveEmails(now);
  return Response.json({ archived, emails }, { headers: { "Cache-Control": "no-store" } });
}
