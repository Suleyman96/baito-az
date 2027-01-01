import { endpoint, route } from "@/server/api/endpoint";
import { removeAlert } from "@/server/services/job-alerts";
import { fail, ok } from "@/server/services/result";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  DELETE: endpoint("deleteJobAlert", async ({ viewer, params }) => ((await removeAlert(viewer, params.id)).count > 0 ? ok(null) : fail("NOT_FOUND"))),
});
