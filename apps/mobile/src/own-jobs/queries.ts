import type { BodyOf } from "@baito/contracts";
import { FORM_FIELD } from "@baito/contracts";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { useFocusEffect, useIsFocused } from "expo-router";
import { useCallback } from "react";

import { api } from "@/api";
import { ApiError } from "@/api/errors";
import type { AnswerOf, OwnJob, OwnJobDetail } from "@/api/responses";
import { meKey } from "@/me/queries";

const ownJobsKey = ["me", "own-jobs"];
type OwnJobPages = InfiniteData<AnswerOf<"getOwnJobs">>;

/**
 * The server says only once that a decision is new, in whatever answer comes first. Kept here until the list is left,
 * so that the mark does not disappear under the user's eyes when the list is loaded again.
 */
const newDecisions = new Set<string>();
export function keepNewMark<Job extends OwnJob | OwnJobDetail>(job: Job): Job {
  if (job.newDecision) newDecisions.add(job.id);
  return newDecisions.has(job.id) ? { ...job, newDecision: true } : job;
}

/** A new job moves the pages while the user scrolls, so a job can come twice */
const joinPages = ({ pages }: OwnJobPages): OwnJob[] => [
  ...new Map(pages.flatMap((page) => page.items).map((item) => [item.id, item])).values(),
];

/**
 * The employer's jobs, newest first. Loading them marks the admins' decisions as seen, so it happens only while the
 * list is looked at: a tab stays alive behind the others. Each visit loads them again
 */
export function useOwnJobs() {
  const queryClient = useQueryClient();
  useFocusEffect(useCallback(() => () => newDecisions.clear(), []));
  return useInfiniteQuery({
    queryKey: ownJobsKey,
    queryFn: async ({ pageParam, signal }) => {
      const page = await api("getOwnJobs", { query: { cursor: pageParam }, signal });
      // The number at the tab was about these
      if (page.items.some(({ newDecision }) => newDecision)) void queryClient.invalidateQueries({ queryKey: meKey });
      return { ...page, items: page.items.map(keepNewMark) };
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    select: joinPages,
    enabled: useIsFocused(),
    staleTime: 0,
  });
}

/** One job with the values of its form, to change it or to copy it. Loaded once for each form */
export function useOwnJobForm(id: string | undefined, { purpose, enabled }: { purpose: "edit" | "copy"; enabled: boolean }) {
  return useQuery({
    queryKey: ["me", "own-job", id, purpose],
    queryFn: async ({ signal }) => keepNewMark(await api("getOwnJob", { params: { id: id ?? "" }, query: { purpose }, signal })),
    enabled: enabled && id !== undefined,
    staleTime: 0,
    gcTime: 0,
  });
}

/** The employer's company: where it is, and its phone */
export const useOwnCompany = ({ enabled }: { enabled: boolean }) =>
  useQuery({
    queryKey: ["me", "company"],
    queryFn: ({ signal }) => api("getMyCompany", { signal }),
    enabled,
    staleTime: 0,
  });

/** After a change of a job: its applications, hires, reviews and counts are all about it, and so are the public lists */
export function useReloadAfterChange() {
  const queryClient = useQueryClient();
  return () => {
    for (const queryKey of [["me"], ["jobs"], ["map"]]) void queryClient.invalidateQueries({ queryKey });
  };
}

/** What the app knew about the job was out of date */
export const isJobChanged = (error: unknown) =>
  error instanceof ApiError && (error.fields[FORM_FIELD] === "jobChanged" || error.code === "NOT_FOUND");

export type JobChange = { action: "close" | "reopen" | "complete" } | { action: "reactivate"; body: BodyOf<"reactivateJob"> };

const endpointOf = { close: "closeJob", reopen: "reopenJob", complete: "completeJob" } as const;

/** Repeating a change that was made already is not an error, so trying again is safe */
export function useChangeJob(id: string) {
  const queryClient = useQueryClient();
  const reload = useReloadAfterChange();
  return useMutation({
    mutationFn: (change: JobChange) =>
      change.action === "reactivate"
        ? api("reactivateJob", { params: { id }, body: change.body })
        : api(endpointOf[change.action], { params: { id } }),
    onSuccess: (answer) => {
      const job = keepNewMark(answer);
      queryClient.setQueryData<OwnJobPages>(
        ownJobsKey,
        (data) =>
          data && {
            ...data,
            pages: data.pages.map((page) => ({ ...page, items: page.items.map((item) => (item.id === id ? job : item)) })),
          },
      );
      reload();
    },
    onError: (error) => {
      if (isJobChanged(error)) reload();
    },
  });
}
