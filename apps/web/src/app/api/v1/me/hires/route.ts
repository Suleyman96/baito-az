import { endpoint, route } from "@/server/api/endpoint";
import { getEmployerHires } from "@/server/services/employer-hires";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  GET: endpoint("getHires", ({ viewer, query }) => getEmployerHires(viewer, query)),
});
