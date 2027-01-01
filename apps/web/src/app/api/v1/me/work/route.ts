import { endpoint, route } from "@/server/api/endpoint";
import { getSeekerWork } from "@/server/services/seeker-work";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  GET: endpoint("getWork", ({ viewer, query }) => getSeekerWork(viewer, query)),
});
