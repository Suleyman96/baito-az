import { endpoint, route } from "@/server/api/endpoint";
import { endSession } from "@/server/services/sessions";

export const { GET, POST, PUT, PATCH, DELETE } = route({ DELETE: endpoint("deleteSession", ({ viewer, params }) => endSession(viewer, params.id)) });
