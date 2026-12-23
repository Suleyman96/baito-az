import type { BodyOf } from "@baito/contracts";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import { api } from "@/api";
import { ApiError } from "@/api/errors";
import type { Job, OwnApplication } from "@/api/responses";
import { useSession } from "@/auth/session";

const applicationsKey = ["me", "applications"];

/** The user's applications, newest first */
export function useMyApplications() {
  return useInfiniteQuery({
    queryKey: applicationsKey,
    queryFn: ({ pageParam, signal }) => api("getMyApplications", { query: { cursor: pageParam }, signal }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    select: ({ pages }) => pages.flatMap((page) => page.items),
    enabled: useSession().status === "user",
    // The employer may have answered since
    staleTime: 0,
  });
}

/** Sends an application with the current CV. A repeated request gives the first application, so trying again is safe */
export function useApply(jobId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: BodyOf<"apply">) => api("apply", { params: { id: jobId }, body }),
    onSuccess: ({ id, status, createdAt }: OwnApplication) => {
      queryClient.setQueriesData<Job>(
        { queryKey: ["jobs", "detail", jobId] },
        (job) => job && { ...job, myApplication: { id, status, createdAt } },
      );
      queryClient.invalidateQueries({ queryKey: applicationsKey });
    },
    onError: (error) => {
      // What the screen knew about the job or the CV was out of date
      if (!(error instanceof ApiError) || !["NOT_FOUND", "VALIDATION"].includes(error.code)) return;
      queryClient.invalidateQueries({ queryKey: ["jobs", "detail", jobId] });
      queryClient.invalidateQueries({ queryKey: ["me", "account"] });
    },
  });
}
