import { configSchema, type Config, type JobCard, type JobsPage, type QueryOf } from "@baito/contracts";
import { keepPreviousData, useInfiniteQuery, useQuery, type InfiniteData } from "@tanstack/react-query";

import { api } from "@/api";
import { useStrings } from "@/i18n";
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

/** All jobs that fit the filters, page by page */
export function useJobs(query: JobsQuery) {
  return useInfiniteQuery({
    queryKey: ["jobs", "list", query],
    queryFn: ({ pageParam, signal }) => api("getJobs", { query: { ...query, cursor: pageParam }, signal }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    select: joinPages,
    // While typing, the last results stay until the new ones are there
    placeholderData: keepPreviousData,
  });
}

/** A few jobs for a section of the home screen */
export function useJobSection(query: JobsQuery) {
  return useQuery({
    queryKey: ["jobs", "section", query],
    queryFn: ({ signal }) => api("getJobs", { query: { limit: 10, ...query }, signal }),
    select: (page) => page.items,
  });
}

export function useJob(id: string) {
  return useQuery({ queryKey: ["jobs", "detail", id], queryFn: ({ signal }) => api("getJob", { params: { id }, signal }) });
}
