import "server-only";
import { randomUUID } from "node:crypto";
import { endpoints, FORM_FIELD, HEADERS, positionHeaderSchema, TOO_LARGE_KEYS, toFieldErrors, type EndpointKey, type ParamsOf, type ParsedBodyOf, type ResponseOf, type UserPosition } from "@baito/contracts";
import type { z } from "zod";
import { clientIp } from "@/server/client-ip";
import { describeError } from "@/server/log";
import { fail, failForm, type Client, type Result, type Viewer } from "@/server/services/result";
import { getViewerByToken } from "@/server/services/sessions";
import { isOutdated } from "./app-version";
import { readJson } from "./body";
import { dataResponse, errorResponse } from "./responses";

// Everything the routes of /api/v1 have in common. A route names its endpoint in packages/contracts and gives a
// function that calls a service; login, checks, errors and headers follow from the contract.

type Endpoints = typeof endpoints;
type QueryOf<Key extends EndpointKey> = Endpoints[Key] extends { query: infer Query extends z.ZodType } ? z.output<Query> : undefined;
type ViewerOf<Key extends EndpointKey> = Endpoints[Key]["auth"] extends "none" ? null : Endpoints[Key]["auth"] extends "optional" ? Viewer | null : Viewer;

export type Context<Key extends EndpointKey> = {
  viewer: ViewerOf<Key>;
  /** Values from the path */
  params: ParamsOf<Key>;
  query: QueryOf<Key>;
  body: ParsedBodyOf<Key>;
  client: Client;
  /** Where the user is, for the endpoints that read X-Position; null when it was not sent */
  position: UserPosition | null;
};

/** For all others the header is ignored. Their answers can be cached, so they must not depend on it */
const POSITION_ENDPOINTS: EndpointKey[] = ["getJobs", "getJob"];

type RouteHandler = (request: Request, context: { params: Promise<unknown> }) => Promise<Response>;

/** What a route gives back. `existing`: the request made nothing new, so 201 becomes 200. `file`: an answer that is not JSON */
type Answer<Data> = Result<Data> | { ok: true; data: Data; existing: true } | { ok: true; file: Response };

/** For a repeated request: the answer is what an earlier one made */
export const okExisting = <Data>(data: Data) => ({ ok: true as const, data, existing: true as const });

type Options = {
  /** Cache-Control of a successful answer that is the same for everyone. Everything else is "no-store" */
  publicCache?: string;
};

/** The Bearer token of a request; undefined when the header is missing or is not a Bearer header */
const bearerToken = (headers: Headers) => /^Bearer +(\S+) *$/i.exec(headers.get("authorization") ?? "")?.[1];

/** Fields that do not fit the contract. A file that is only too big has a code of its own */
function bodyProblem(fields: ReturnType<typeof toFieldErrors>) {
  const tooLarge = Object.values(fields).every((key) => (TOO_LARGE_KEYS as readonly (string | undefined)[]).includes(key));
  return fail(tooLarge ? "TOO_LARGE" : "VALIDATION", fields);
}

/** Did PostgreSQL refuse a text because of a zero character? Our own texts never have one, so it came with the request */
function hasZeroCharacter(error: unknown) {
  const { meta } = error as { meta?: { driverAdapterError?: { cause?: { originalCode?: string } } } };
  return error instanceof Error && meta?.driverAdapterError?.cause?.originalCode === "22021";
}

/** Who asks. Only the Authorization header counts: cookies are never read, so other sites cannot act for a user. */
async function authenticate(headers: Headers, auth: Endpoints[EndpointKey]["auth"]): Promise<{ ok: true; data: Viewer | null } | ReturnType<typeof fail>> {
  if (auth === "none") return { ok: true, data: null };
  if (auth === "optional" && !headers.has("authorization")) return { ok: true, data: null };
  const viewer = await getViewerByToken(bearerToken(headers), "MOBILE");
  if (!viewer) return fail("UNAUTHENTICATED");
  if (auth === "seeker" && viewer.role !== "SEEKER") return failForm("FORBIDDEN", "seekersOnly");
  if (auth === "employer" && viewer.role !== "EMPLOYER") return failForm("FORBIDDEN", "employersOnly");
  return { ok: true, data: viewer };
}

/** The handler of one endpoint: `export const { GET, ... } = route({ GET: endpoint("getMe", ...) })`. */
export function endpoint<Key extends EndpointKey>(key: Key, handle: (context: Context<Key>) => Promise<Answer<ResponseOf<Key>>>, { publicCache }: Options = {}): RouteHandler {
  const definition: { auth: Endpoints[EndpointKey]["auth"]; status: number; query?: z.ZodType; body?: z.ZodType; response: z.ZodType | null } = endpoints[key];

  return async (request, context) => {
    // First and outside the try: it tells Next.js that the answer depends on the request
    const { headers } = request;
    const requestId = randomUUID();
    try {
      // The app reads from /config that it is too old, so that one always answers
      if (key !== "getConfig" && isOutdated(headers)) return errorResponse(fail("UPDATE_REQUIRED"), requestId);

      const viewer = await authenticate(headers, definition.auth);
      if (!viewer.ok) return errorResponse(viewer, requestId);

      const params = (await context.params) as Record<string, string>;
      // PostgreSQL text cannot hold a zero character, so nothing has such an id
      if (Object.values(params ?? {}).some((value) => value.includes("\0"))) return errorResponse(fail("NOT_FOUND"), requestId);

      const query = definition.query?.safeParse(Object.fromEntries(new URL(request.url).searchParams));
      if (query && !query.success) return errorResponse(fail("VALIDATION", toFieldErrors(query.error)), requestId);

      const positionHeader = POSITION_ENDPOINTS.includes(key) ? headers.get(HEADERS.position) : null;
      const position = positionHeader === null ? null : positionHeaderSchema.safeParse(positionHeader);
      if (position && !position.success) return errorResponse(fail("VALIDATION", { position: "locationInvalid" }), requestId);

      let body: unknown;
      if (definition.body) {
        const json = await readJson(request);
        if (!json.ok) return errorResponse(json.code === "TOO_LARGE" ? fail(json.code) : fail(json.code, { [FORM_FIELD]: "invalid" }), requestId);
        const parsed = definition.body.safeParse(json.value);
        if (!parsed.success) return errorResponse(bodyProblem(toFieldErrors(parsed.error)), requestId);
        body = parsed.data;
      }

      const input = { viewer: viewer.data, params, query: query?.data, body, client: { ip: clientIp(headers) }, position: position?.data ?? null };
      const result = await handle(input as Context<Key>);
      if (!result.ok) return errorResponse(result, requestId);
      if ("file" in result) return result.file;
      // Checked on the way out too: fields that are not in the contract are dropped, and a wrong answer is our error
      const status = "existing" in result ? 200 : definition.status;
      return dataResponse(definition.response?.parse(result.data), status, publicCache);
    } catch (error) {
      if (hasZeroCharacter(error)) return errorResponse(fail("VALIDATION", { [FORM_FIELD]: "invalid" }), requestId);
      // Never the request itself: it can hold a password, a token or the user's position
      console.error(`API error ${requestId} ${key}:`, describeError(error));
      return errorResponse(fail("INTERNAL"), requestId);
    }
  };
}

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
type Method = (typeof METHODS)[number];

/** Nothing at this address, in the API's own error format. */
const notFound: RouteHandler = async (request) => {
  // Read so that Next.js does not build this answer, and its requestId, in advance
  void request.headers.get("accept");
  return errorResponse(fail("NOT_FOUND"), randomUUID());
};

/** All methods of one address; those without an endpoint answer 404 in the API's error format. */
export const route = (handlers: Partial<Record<Method, RouteHandler>> = {}) =>
  Object.fromEntries(METHODS.map((method) => [method, handlers[method] ?? notFound])) as Record<Method, RouteHandler>;
