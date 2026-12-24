import { endpoint, route } from "@/server/api/endpoint";
import { listSessions } from "@/server/services/sessions";

export const { GET, POST, PUT, PATCH, DELETE } = route({ GET: endpoint("getSessions", ({ viewer }) => listSessions(viewer)) });
