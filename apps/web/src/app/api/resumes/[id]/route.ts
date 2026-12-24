import { getCurrentUser } from "@/lib/auth/session";
import { resumeResponse } from "@/server/api/resume-response";
import { openResume } from "@/server/services/files";

/**
 * Serves a CV to its owner, admins and the employers it was sent to; everyone else gets 404
 * (not 403, so the existence of a CV is not revealed).
 */
export async function GET(request: Request, { params }: RouteContext<"/api/resumes/[id]">) {
  const { id } = await params;
  const resume = await openResume(await getCurrentUser(), id);
  if (!resume) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  return resumeResponse(resume, new URL(request.url).searchParams.has("download"));
}
