import { after } from "next/server";
import { notifyNewApplication } from "@/lib/notify";
import { endpoint, okExisting, route } from "@/server/api/endpoint";
import { applyOnce } from "@/server/services/applications";
import { ok } from "@/server/services/result";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  POST: endpoint("apply", async ({ viewer, params, body }) => {
    const result = await applyOnce(viewer, params.id, body.message);
    if (!result.ok) return result;
    const { application, created } = result.data;
    if (!created) return okExisting(application);
    // After the answer, as on the website: the job seeker never waits for the employer's email
    after(() => notifyNewApplication(application.id));
    return ok(application);
  }),
});
