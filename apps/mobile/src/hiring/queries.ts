import type { BodyOf } from "@baito/contracts";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";

import { api } from "@/api";
import { ApiError } from "@/api/errors";
import { useIsEmployer } from "@/auth/seeker-only";
import { meKey } from "@/me/queries";
import { notificationsKey } from "@/notifications/queries";
import type { WorkView } from "@/work/queries";

const receivedKey = ["me", "received-applications"];
const listKey = [...receivedKey, "list"];
const detailKey = (id: string) => [...receivedKey, "detail", id];
const hiresKey = ["me", "hires"];

/** Who applied, newest first. Loading the list marks nothing as seen */
export function useReceivedApplications(jobId: string | undefined) {
  return useInfiniteQuery({
    queryKey: [...listKey, jobId ?? null],
    queryFn: ({ pageParam, signal }) => api("getReceivedApplications", { query: { jobId, cursor: pageParam }, signal }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    // New applications move the pages while the user scrolls, so one can come twice
    select: ({ pages }) => [...new Map(pages.flatMap((page) => page.items).map((item) => [item.id, item])).values()],
    enabled: useIsEmployer(),
    staleTime: 0,
  });
}

/** One application. The server counts it as seen from then on, so only the screen that shows it asks */
export function useReceivedApplication(id: string) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: detailKey(id),
    queryFn: async ({ signal }) => {
      const application = await api("getReceivedApplication", { params: { id }, signal });
      if (application.isNew) {
        // Its notification is read now, too
        for (const queryKey of [listKey, meKey, notificationsKey]) void queryClient.invalidateQueries({ queryKey });
      }
      return application;
    },
    enabled: useIsEmployer(),
    staleTime: 0,
  });
}

/**
 * What an answer or a completed job changes: nearly everything of the account. The lists of the own jobs count as
 * seen when they are loaded, so they only load again once someone looks at them
 */
function refreshHiring(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: ["me"], refetchType: "none" });
  for (const queryKey of [listKey, hiresKey, meKey]) void queryClient.invalidateQueries({ queryKey });
}

const isOutdated = (error: unknown) => error instanceof ApiError && ["NOT_FOUND", "CONFLICT"].includes(error.code);

export function useAnswerApplication(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (status: BodyOf<"answerApplication">["status"]) =>
      api("answerApplication", { params: { id }, body: { status } }),
    onSuccess: (application) => {
      refreshHiring(queryClient);
      queryClient.setQueryData(detailKey(id), application);
    },
    onError: (error) => {
      // Withdrawn, or the work began or ended meanwhile
      if (isOutdated(error)) void queryClient.invalidateQueries({ queryKey: receivedKey });
    },
  });
}

/** The people the employer hired, by job. The numbers of both views and the agreements without a job come with the first page */
export function useHires(view: WorkView) {
  return useInfiniteQuery({
    queryKey: [...hiresKey, view],
    queryFn: ({ pageParam, signal }) => api("getHires", { query: { view, cursor: pageParam }, signal }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    select: ({ pages }) => ({
      items: pages.flatMap((page) => page.items),
      currentCount: pages[0]?.currentCount ?? 0,
      pastCount: pages[0]?.pastCount ?? 0,
      agreements: pages[0]?.agreements ?? [],
    }),
    enabled: useIsEmployer(),
    // An offer may have been accepted or cancelled since
    staleTime: 0,
  });
}

export function useCompleteJob() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api("completeJob", { params: { id } }),
    onSuccess: () => refreshHiring(queryClient),
    onError: (error) => {
      if (isOutdated(error)) void queryClient.invalidateQueries({ queryKey: hiresKey });
    },
  });
}
