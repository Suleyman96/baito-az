import { endpoint, route } from "@/server/api/endpoint";
import { changePassword } from "@/server/services/passwords";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  PUT: endpoint("changePassword", ({ viewer, body }) => changePassword(viewer, body)),
});
