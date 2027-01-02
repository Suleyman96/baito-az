import { after } from "next/server";
import { notifyAdmins } from "@/lib/notify-admins";
import { endpoint, route } from "@/server/api/endpoint";
import { toChangedJob } from "@/server/services/own-job-view";
import { reopenJob } from "@/server/services/own-jobs";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  POST: endpoint("reopenJob", async ({ viewer, params }) => {
    const result = await reopenJob(viewer, params.id);
    if (!result.ok) return result;
    if (result.data.changed) after(notifyAdmins);
    return toChangedJob(viewer, params.id, "reopen");
  }),
});
