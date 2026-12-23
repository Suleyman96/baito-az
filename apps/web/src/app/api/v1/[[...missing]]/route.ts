import { route } from "@/server/api/endpoint";

/** Every address of /api/v1 without an endpoint, so the app gets JSON instead of the website's 404 page. */
export const { GET, POST, PUT, PATCH, DELETE } = route();
