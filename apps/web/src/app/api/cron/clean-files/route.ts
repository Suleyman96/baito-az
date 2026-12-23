import { isScheduler, notTheScheduler } from "@/server/api/cron";
import { cleanUpFiles } from "@/server/services/uploads";

export const maxDuration = 60;

/**
 * The daily clean-up (vercel.json → crons): deletes uploads nobody used in time and the stored files of deleted
 * pictures, CVs and accounts that could not be deleted at once. Answers 500 when storage refused, so the run is
 * shown as failed; the next one tries again.
 */
export async function GET(request: Request) {
  if (!isScheduler(request)) return notTheScheduler();
  const result = await cleanUpFiles();
  return Response.json(result, { status: result.failed ? 500 : 200, headers: { "Cache-Control": "no-store" } });
}
