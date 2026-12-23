import type { JobCard } from "@baito/contracts";

import { getSession, onSessionChange } from "@/auth/session";
import { createStore, useStore } from "@/storage/store";

/** Until the saved-jobs endpoints exist (M4) they are kept only while the app is open and the user logged in */
const savedJobs = createStore<readonly JobCard[]>([]);

onSessionChange(() => {
  if (getSession().status === "guest") savedJobs.set([]);
});

export const useSavedJobs = () => useStore(savedJobs);
export const useIsSaved = (jobId: string) => useSavedJobs().some((job) => job.id === jobId);

export const unsaveJob = (jobId: string) => savedJobs.set(savedJobs.get().filter((job) => job.id !== jobId));
export const saveJob = (job: JobCard) => savedJobs.set([job, ...savedJobs.get().filter((other) => other.id !== job.id)]);
