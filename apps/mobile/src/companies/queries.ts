import { useInfiniteQuery, useQuery } from "@tanstack/react-query";

import { api } from "@/api";

/** Employers with jobs right now, most jobs first */
export function useCompanies() {
  return useInfiniteQuery({
    queryKey: ["companies", "list"],
    queryFn: ({ pageParam, signal }) => api("getCompanies", { query: { cursor: pageParam }, signal }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    // The pages move when an employer gets a new job
    select: ({ pages }) => [...new Map(pages.flatMap((page) => page.items).map((item) => [item.id, item])).values()],
  });
}

export function useCompany(id: string) {
  return useQuery({
    queryKey: ["companies", "detail", id],
    queryFn: ({ signal }) => api("getCompany", { params: { id }, signal }),
  });
}
