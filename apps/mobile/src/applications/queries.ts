import type { BodyOf } from "@baito/contracts";
import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData, type QueryClient } from "@tanstack/react-query";

import { api } from "@/api";
import { ApiError } from "@/api/errors";
import type { AnswerOf, Job, OwnApplication } from "@/api/responses";
import { useSession } from "@/auth/session";

const applicationsKey = ["me", "applications"];
type ApplicationsPages = InfiniteData<AnswerOf<"getMyApplications">>;

/** The job's own page shows the same application */
function updateJob(queryClient: QueryClient, jobId: string, { id, status, createdAt }: OwnApplication) {
  queryClient.setQueriesData<Job>(
    { queryKey: ["jobs", "detail", jobId] },
    (job) => job && { ...job, myApplication: { id, status, createdAt } },
  );
}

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
    onSuccess: (application) => {
      updateJob(queryClient, jobId, application);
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

/** Takes an application back. A repeated request changes nothing, so trying again is safe */
export function useWithdraw(jobId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (applicationId: string) => api("withdrawApplication", { params: { id: applicationId } }),
    onSuccess: (application) => {
      updateJob(queryClient, jobId, application);
      // What an accepted application had opened, such as a private person's address, closes again
      queryClient.setQueriesData<Job>(
        { queryKey: ["jobs", "detail", jobId] },
        (job) => job && (job.company.isPrivatePerson ? { ...job, address: null } : job),
      );
      queryClient.invalidateQueries({ queryKey: ["jobs", "detail", jobId] });
      queryClient.setQueryData<ApplicationsPages>(
        applicationsKey,
        (data) =>
          data && {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              items: page.items.map((item) => (item.id === application.id ? application : item)),
            })),
          },
      );
      queryClient.invalidateQueries({ queryKey: applicationsKey });
    },
    onError: (error) => {
      // The employer answered or completed the job meanwhile
      if (!(error instanceof ApiError) || !["NOT_FOUND", "CONFLICT"].includes(error.code)) return;
      queryClient.invalidateQueries({ queryKey: applicationsKey });
      queryClient.invalidateQueries({ queryKey: ["jobs", "detail", jobId] });
    },
  });
}
