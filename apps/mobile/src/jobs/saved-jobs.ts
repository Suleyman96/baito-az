import type { JobCard, SavedJobsPage } from "@baito/contracts";
import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData, type QueryClient } from "@tanstack/react-query";
import { Alert } from "react-native";

import { api } from "@/api";
import { errorText } from "@/api/errors";
import { useSession } from "@/auth/session";
import { useStrings } from "@/i18n";

const savedKey = ["me", "saved"];

/** The user's saved jobs, last saved first */
export function useSavedJobs() {
  return useInfiniteQuery({
    queryKey: savedKey,
    queryFn: ({ pageParam, signal }) => api("getSavedJobs", { query: { cursor: pageParam }, signal }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    select: ({ pages }) => pages.flatMap((page) => page.items),
    enabled: useSession().status === "user",
  });
}

type JobAnswer = JobCard | { items: JobCard[] } | { pages: { items: JobCard[] }[] };

/** Marks the job in an answer of getJobs or getJob */
function markSaved<Answer extends JobAnswer>(answer: Answer, jobId: string, saved: boolean): Answer {
  if ("pages" in answer) return { ...answer, pages: answer.pages.map((page) => markSaved(page, jobId, saved)) };
  if ("items" in answer) return { ...answer, items: answer.items.map((job) => markSaved(job, jobId, saved)) };
  return answer.id === jobId ? { ...answer, saved } : answer;
}

/** Everything on the phone that shows this job, at once */
function showSaved(queryClient: QueryClient, jobId: string, saved: boolean) {
  queryClient.setQueriesData<JobAnswer>({ queryKey: ["jobs"] }, (answer) => answer && markSaved(answer, jobId, saved));
  if (saved) return;
  queryClient.setQueryData<InfiniteData<SavedJobsPage>>(
    savedKey,
    (answer) =>
      answer && {
        ...answer,
        pages: answer.pages.map((page) => ({ ...page, items: page.items.filter(({ job }) => job.id !== jobId) })),
      },
  );
}

/** Saves the job or takes it off the list. The heart changes at once, and back if the server does not agree */
export function useSaveJob(jobId: string) {
  const strings = useStrings();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (saved: boolean) => api(saved ? "saveJob" : "unsaveJob", { params: { jobId } }),
    // One after the other, so that the last tap decides
    scope: { id: `save-${jobId}` },
    onMutate: (saved) => showSaved(queryClient, jobId, saved),
    // Again, in case a list brought the old state meanwhile
    onSuccess: (_answer, saved) => showSaved(queryClient, jobId, saved),
    onError: (error, saved) => {
      showSaved(queryClient, jobId, !saved);
      Alert.alert(saved ? strings.saved.saveFailed : strings.saved.removeFailed, errorText(error, strings));
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: savedKey });
      // A list asked for before this change would bring the old state
      if (queryClient.isFetching({ queryKey: ["jobs"] })) queryClient.invalidateQueries({ queryKey: ["jobs"] });
    },
  });
}
