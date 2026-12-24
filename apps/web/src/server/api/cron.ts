import { timingSafeEqual } from "node:crypto";

/** Is this the scheduler, which sends "Authorization: Bearer <CRON_SECRET>"? Vercel Cron does this by itself */
export function isScheduler(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export const notTheScheduler = () => new Response("Unauthorized", { status: 401, headers: { "Cache-Control": "no-store" } });
