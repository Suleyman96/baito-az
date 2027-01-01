import { archiveExpiredJobs, rejectLateJobs, sendArchiveEmails } from "@/lib/job-archive";
import { notifyReview } from "@/lib/notify";
import { notifyAdmins } from "@/lib/notify-admins";
import { isScheduler, notTheScheduler } from "@/server/api/cron";
import { sendAlertEmails } from "@/server/services/job-alerts";
import { sendPush } from "@/server/services/push";

// Archiving can take a while with many jobs and emails
export const maxDuration = 60;

/**
 * The scheduled archive run (vercel.json → crons): archives jobs whose listing period ended and emails
 * their employers, retrying failed emails. Listings already hide such jobs at their end time; this makes
 * it final, notifies the employer and sends the email. It also answers for one-day jobs that nobody reviewed in time, and
 * reminds the admins of what still waits for them. Last it emails job seekers the new jobs they asked for.
 */
export async function GET(request: Request) {
  if (!isScheduler(request)) return notTheScheduler();
  const now = new Date();
  const archived = await archiveExpiredJobs(now);
  await sendPush({ type: "JOB_ARCHIVED" });
  const emails = await sendArchiveEmails(now);
  const late = await rejectLateJobs(now);
  for (const id of late) await notifyReview(id);
  await notifyAdmins();
  const alerts = await sendAlertEmails(now);
  return Response.json({ archived, emails, late: late.length, alerts }, { headers: { "Cache-Control": "no-store" } });
}
