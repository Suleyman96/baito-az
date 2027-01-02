import type { WorkerCard } from "@baito/contracts";
import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/api";
import { ApiError } from "@/api/errors";
import { useSession } from "@/auth/session";
import { typingPauseMs, useSettled } from "@/components/use-settled";

import { toWorkersQuery, type WorkerFilters, type WorkersQuery } from "./worker-filters";

/** What to ask for: what is being typed waits for a pause, an emptied field does not */
export function useWorkersQuery(filters: WorkerFilters): WorkersQuery {
  const text = useSettled(filters.text, typingPauseMs);
  const payMax = useSettled(filters.payMax, typingPauseMs);
  return toWorkersQuery({ ...filters, text: filters.text && text, payMax: filters.payMax && payMax });
}

/** Everyone who fits the filters, page by page */
export function useWorkers(query: WorkersQuery) {
  const queryClient = useQueryClient();
  const queryKey = ["workers", "list", query];
  const results = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam, signal }) => api("getWorkers", { query: { ...query, cursor: pageParam }, signal }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    // A changed profile moves the pages while the user scrolls, so someone can come twice
    select: ({ pages }): { workers: WorkerCard[]; complete: boolean } => ({
      workers: [...new Map(pages.flatMap((page) => page.items).map((worker) => [worker.id, worker])).values()],
      complete: pages.at(-1)?.nextCursor === null,
    }),
    placeholderData: keepPreviousData,
  });

  function fetchNextPage() {
    const { error } = results;
    // The server no longer knows where the list stopped, so it starts again
    if (error instanceof ApiError && error.fields.cursor) return queryClient.resetQueries({ queryKey, exact: true });
    return results.fetchNextPage();
  }

  return { ...results, fetchNextPage };
}

/** The profiles changed last, for the home screen */
export function useLatestWorkers(limit: number) {
  return useQuery({
    queryKey: ["workers", "latest", limit],
    queryFn: ({ signal }) => api("getWorkers", { query: { limit }, signal }),
    select: (page) => page.items,
  });
}

/** Everyone on the map at once: moving it asks for nothing */
export function useWorkerPins(query: WorkersQuery) {
  return useQuery({
    queryKey: ["workers", "map", query],
    queryFn: ({ signal }) => api("getWorkersMap", { query, signal }),
    placeholderData: keepPreviousData,
  });
}

export const workerKey = (id: string) => ["workers", "detail", id];

/** A public profile. Someone who hides theirs still sees it, so each account has its own answer */
export function useWorker(id: string) {
  const session = useSession();
  return useQuery({
    queryKey: [...workerKey(id), session.status === "user" ? session.account.id : null],
    queryFn: ({ signal }) => api("getWorker", { params: { id }, signal }),
  });
}
