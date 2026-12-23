import { endpoint, route } from "@/server/api/endpoint";
import { resumeResponse } from "@/server/api/resume-response";
import { openResume } from "@/server/services/files";
import { fail } from "@/server/services/result";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  GET: endpoint("getResumeFile", async ({ viewer, params, query }) => {
    const resume = await openResume(viewer, params.id);
    return resume ? { ok: true, file: resumeResponse(resume, query.download !== undefined) } : fail("NOT_FOUND");
  }),
});
