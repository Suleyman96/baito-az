import { endpoint, okExisting, route } from "@/server/api/endpoint";
import { addAlert, listAlerts, MAX_ALERTS, toApiAlert } from "@/server/services/job-alerts";
import { ok } from "@/server/services/result";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  GET: endpoint("getJobAlerts", async ({ viewer }) => ok({ items: (await listAlerts(viewer)).map(toApiAlert), max: MAX_ALERTS })),
  POST: endpoint("addJobAlert", async ({ viewer, body }) => {
    const result = await addAlert(viewer, { district: body.district ?? "", category: body.category ?? "" });
    if (!result.ok) return result;
    const alert = toApiAlert(result.data.alert);
    return result.data.added ? ok(alert) : okExisting(alert);
  }),
});
