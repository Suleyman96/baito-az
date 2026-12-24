import { configSchema, type Config, type EmploymentType, type JobCard, type JobsPage, type QueryOf } from "@baito/contracts";
import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";

import { api } from "@/api";
import { ApiError } from "@/api/errors";
import { useStrings } from "@/i18n";
import { useUserPosition } from "@/location/position";
import type { Bounds } from "@/map/areas";
import { createSavedValue } from "@/storage/saved-value";

import type { DistrictName } from "./format-job";

type JobsQuery = NonNullable<QueryOf<"getJobs">>;

const hour = 60 * 60 * 1000;

/** The last answer of getConfig, so that the app can start without internet */
export const savedConfig = createSavedValue<Config | null>("baito.config", configSchema.nullable(), null);

export function useConfig() {
  return useQuery({
    queryKey: ["config"],
    queryFn: async ({ signal }) => {
      const config = await api("getConfig", { signal });
      savedConfig.set(config);
      return config;
    },
    staleTime: hour,
    // Shown at once, and still replaced by a fresh answer
    initialData: () => savedConfig.get() ?? undefined,
    initialDataUpdatedAt: 0,
  });
}

/** District names in the app's language where it has them, otherwise in Azerbaijani */
export function useDistrictName(): DistrictName {
  const strings = useStrings();
  const districts = useConfig().data?.districts;
  return (slug) => {
    const translated: Record<string, string> = strings.district;
    return translated[slug] ?? districts?.find((district) => district.slug === slug)?.name ?? slug;
  };
}

export function useLocations(district: string | null) {
  return useQuery({
    queryKey: ["locations", district],
    queryFn: ({ signal }) => api("getLocations", { params: { slug: district ?? "" }, signal }),
    enabled: district !== null,
    staleTime: hour,
  });
}

/** New jobs move the pages while the user scrolls, so a job can come twice */
function joinPages({ pages }: InfiniteData<JobsPage>): { jobs: JobCard[]; complete: boolean } {
  const byId = new Map(pages.flatMap((page) => page.items).map((job) => [job.id, job]));
  return { jobs: [...byId.values()], complete: pages.at(-1)?.nextCursor === null };
}

/** All jobs that fit the filters, page by page. Sorting by distance needs the position; without it the newest come first */
export function useJobs({ sort, ...filters }: JobsQuery) {
  const queryClient = useQueryClient();
  const position = useUserPosition();
  const query: JobsQuery = sort && (sort !== "distance" || position) ? { ...filters, sort } : filters;
  const queryKey = ["jobs", "list", query, position];
  const results = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam, signal }) => api("getJobs", { query: { ...query, cursor: pageParam }, position, signal }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    select: joinPages,
    // While typing, the last results stay until the new ones are there
    placeholderData: keepPreviousData,
  });

  function retryNextPage() {
    const { error } = results;
    // The server no longer knows where the list stopped, so it starts again
    if (error instanceof ApiError && error.fields.cursor) queryClient.resetQueries({ queryKey, exact: true });
    else results.fetchNextPage();
  }

  return { ...results, retryNextPage };
}

/** A few jobs for a section of the home screen */
export function useJobSection(query: JobsQuery) {
  const position = useUserPosition();
  return useQuery({
    queryKey: ["jobs", "section", query, position],
    queryFn: ({ signal }) => api("getJobs", { query: { limit: 10, ...query }, position, signal }),
    select: (page) => page.items,
    // Only the distances are new when the position is; another district is another list
    placeholderData: (last, lastQuery) =>
      JSON.stringify(lastQuery?.queryKey[2]) === JSON.stringify(query) ? last : undefined,
  });
}

/** Farther away is not "nearby" */
export const nearbyKm = 50;

/** The nearest jobs; asks nothing while the position is unknown */
export function useNearbyJobs(limit: number) {
  const position = useUserPosition();
  return useQuery({
    queryKey: ["jobs", "nearby", limit, position],
    queryFn: ({ signal }) => api("getJobs", { query: { sort: "distance", radiusKm: nearbyKm, limit }, position, signal }),
    select: (page) => page.items,
    enabled: position !== null,
    placeholderData: (last) => (position ? last : undefined),
  });
}

export function useJob(id: string) {
  const position = useUserPosition();
  return useQuery({
    queryKey: ["jobs", "detail", id, position],
    queryFn: ({ signal }) => api("getJob", { params: { id }, position, signal }),
    placeholderData: (last) => (last?.id === id ? last : undefined),
  });
}

/** The pins of a part of the map. Public data, and never sent with the position */
export function useJobPins(bounds: Bounds, types: EmploymentType[]) {
  return useQuery({
    queryKey: ["map", bounds, types],
    queryFn: ({ signal }) => api("getJobsMap", { query: { ...bounds, types }, signal }),
    placeholderData: keepPreviousData,
  });
}
