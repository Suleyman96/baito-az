import { endpoints, errorResponseSchema, type EndpointKey } from "@baito/contracts";
import { expect } from "vitest";
import { createSession } from "@/server/services/sessions";

type Handler = (request: Request, context: { params: Promise<unknown> }) => Promise<Response>;
type Call = { token?: string; params?: Record<string, string>; query?: string; body?: unknown; headers?: Record<string, string> };

/** A login of the mobile app */
export const tokenOf = async (user: { id: string }) => (await createSession(user.id, { kind: "MOBILE" })).token;

/** Calls an endpoint's route as the app does. A successful answer is checked against the contract. */
export async function callApi(key: EndpointKey, routes: Record<string, Handler>, { token, params = {}, query = "", body, headers = {} }: Call = {}) {
  const { method, response: schema } = endpoints[key];
  const request = new Request(`http://test/api/v1/x${query}`, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const response = await routes[method](request, { params: Promise.resolve(params) });
  const text = await response.text();
  const json = text ? JSON.parse(text) : null;
  if (!response.ok) return { status: response.status, code: errorResponseSchema.parse(json).error.code, fields: json.error.fields, json };
  expect(schema ? schema.parse(json) : null).toEqual(json);
  return { status: response.status, json, cache: response.headers.get("cache-control") };
}
