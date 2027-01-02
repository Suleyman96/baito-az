import { after } from "next/server";
import { endpoint, route } from "@/server/api/endpoint";
import { toChangedJob } from "@/server/services/own-job-view";
import { closeJob } from "@/server/services/own-jobs";
import { sendPush } from "@/server/services/push";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  POST: endpoint("closeJob", async ({ viewer, params }) => {
    const result = await closeJob(viewer, params.id);
    if (!result.ok) return result;
    if (result.data.told) after(() => sendPush({ type: "JOB_CLOSED" }));
    return toChangedJob(viewer, params.id, "close");
  }),
});
