import { ERROR_STATUS, type ErrorResponse } from "@baito/contracts";
import type { Failure } from "@/server/services/result";

/** Answers can hold personal data, so nothing keeps a copy unless an endpoint says it is public */
const PRIVATE = "no-store";

export function errorResponse({ code, fields, retryAfterSeconds }: Omit<Failure, "ok">, requestId: string): Response {
  const hasFields = fields && Object.keys(fields).length > 0;
  const body: ErrorResponse = { error: { code, ...(hasFields ? { fields: fields as ErrorResponse["error"]["fields"] } : {}), requestId } };
  return Response.json(body, {
    status: ERROR_STATUS[code],
    headers: { "Cache-Control": PRIVATE, ...(retryAfterSeconds ? { "Retry-After": String(retryAfterSeconds) } : {}) },
  });
}

export function dataResponse(data: unknown, status: number, cacheControl = PRIVATE): Response {
  const headers = { "Cache-Control": cacheControl };
  return status === 204 ? new Response(null, { status, headers }) : Response.json(data, { status, headers });
}
