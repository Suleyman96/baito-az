import type { JobsMap, JobsPage, UserPosition } from "@baito/contracts";
import type { JobFilters } from "@/lib/filters";
import type { Bounds } from "./areas";
import { formatPosition, POSITION_HEADER } from "./position";

/** The website's filters under the names the API has for them */
export function apiFilters({ q, type, category, district, location, pay, payMin, payMax }: JobFilters): string {
  const named = { q, types: type, categories: category, districts: district, locationId: location, pay, payMin, payMax };
  return new URLSearchParams(Object.entries(named).flatMap(([name, value]) => (value === undefined ? [] : [[name, String(value)]]))).toString();
}

/** Without cookies: nothing here depends on who is logged in, and a position is not sent along with an account. */
async function get<Data>(path: string, filters: string, more: Record<string, string | number>, init: RequestInit): Promise<Data> {
  const query = new URLSearchParams(filters);
  for (const [name, value] of Object.entries(more)) query.set(name, String(value));
  const response = await fetch(`/api/v1${path}?${query}`, { credentials: "omit", ...init });
  if (!response.ok) throw new Error(`API error ${response.status}`);
  return response.json();
}

/** The newest jobs of a rectangle */
export const fetchPins = (filters: string, bounds: Bounds, signal: AbortSignal) => get<JobsMap>("/jobs/map", filters, bounds, { signal });

/** All jobs that fit the filters, nearest first */
export const fetchNearest = (filters: string, position: UserPosition, cursor: string | null, signal?: AbortSignal) =>
  get<JobsPage>("/jobs", filters, { sort: "distance", limit: 20, ...(cursor && { cursor }) }, { signal, cache: "no-store", headers: { [POSITION_HEADER]: formatPosition(position) } });
