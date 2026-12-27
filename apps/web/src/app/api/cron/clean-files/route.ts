import { isScheduler, notTheScheduler } from "@/server/api/cron";
import { deleteExpiredCodes } from "@/server/services/phone-codes";
import { checkPushReceipts } from "@/server/services/push";
import { deleteOldReports } from "@/server/services/reports";
import { cleanUpFiles } from "@/server/services/uploads";

export const maxDuration = 60;

/**
 * The daily clean-up (vercel.json → crons): deletes uploads nobody used in time and the stored files of deleted
 * pictures, CVs and accounts that could not be deleted at once, reports handled more than 12 months ago, codes
 * nobody used, and the push tokens of phones without the app. Answers 500 when storage refused, so the run is shown as failed; the next one
 * tries again.
 */
export async function GET(request: Request) {
  if (!isScheduler(request)) return notTheScheduler();
  const result = await cleanUpFiles();
  await deleteOldReports();
  await deleteExpiredCodes();
  await checkPushReceipts();
  return Response.json(result, { status: result.failed ? 500 : 200, headers: { "Cache-Control": "no-store" } });
}
