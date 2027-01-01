import { after } from "next/server";
import { notifyAdmins } from "@/lib/notify-admins";
import { endpoint, route } from "@/server/api/endpoint";
import { createReport } from "@/server/services/reports";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  POST: endpoint("createReport", async ({ viewer, body }) => {
    const result = await createReport(viewer, body);
    if (result.ok) after(notifyAdmins);
    return result;
  }),
});
