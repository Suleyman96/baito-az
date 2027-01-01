import type { BodyOf, JobAlerts } from "@baito/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/api";
import { useSession } from "@/auth/session";

const alertsKey = ["me", "job-alerts"];

/** What kinds of new jobs the user hears about */
export function useJobAlerts() {
  return useQuery({
    queryKey: alertsKey,
    queryFn: ({ signal }) => api("getJobAlerts", { signal }),
    enabled: useSession().status === "user",
  });
}

/** Turning on the same alert twice gives the first one again */
export function useAddAlert() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: BodyOf<"addJobAlert">) => api("addJobAlert", { body }),
    onSuccess: (alert) =>
      queryClient.setQueryData<JobAlerts>(
        alertsKey,
        (data) => data && { ...data, items: [alert, ...data.items.filter(({ id }) => id !== alert.id)] },
      ),
    // The list may have changed on the website
    onSettled: () => queryClient.invalidateQueries({ queryKey: alertsKey }),
  });
}

export function useRemoveAlert() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api("deleteJobAlert", { params: { id } }),
    onSuccess: (_answer, removed) =>
      queryClient.setQueryData<JobAlerts>(
        alertsKey,
        (data) => data && { ...data, items: data.items.filter(({ id }) => id !== removed) },
      ),
    onSettled: () => queryClient.invalidateQueries({ queryKey: alertsKey }),
  });
}
