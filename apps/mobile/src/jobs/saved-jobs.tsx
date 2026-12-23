import { createContext, use, useMemo, useState, type ReactNode } from "react";

type SavedJobs = {
  savedIds: ReadonlySet<string>;
  toggleSaved: (jobId: string) => void;
};

const SavedJobsContext = createContext<SavedJobs | null>(null);

/** Kept in memory only: saved jobs move to the user's account once the app has login */
export function SavedJobsProvider({ children }: { children: ReactNode }) {
  const [savedIds, setSavedIds] = useState<ReadonlySet<string>>(new Set());

  const value = useMemo(
    () => ({
      savedIds,
      toggleSaved: (jobId: string) =>
        setSavedIds((current) => {
          const next = new Set(current);
          if (!next.delete(jobId)) next.add(jobId);
          return next;
        }),
    }),
    [savedIds],
  );

  return <SavedJobsContext value={value}>{children}</SavedJobsContext>;
}

export function useSavedJobs(): SavedJobs {
  const value = use(SavedJobsContext);
  if (!value) throw new Error("useSavedJobs needs a SavedJobsProvider above it");
  return value;
}
