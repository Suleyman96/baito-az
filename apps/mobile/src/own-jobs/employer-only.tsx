import type { ReactNode } from "react";

import { useSession } from "@/auth/session";
import { EmptyState } from "@/components/empty-state";
import { LoginPrompt } from "@/components/login-prompt";
import { useStrings } from "@/i18n";

/** Own jobs belong to employers: guests are asked to log in, and job seekers are told why there is nothing here */
export function EmployerOnly({ children }: { children: ReactNode }) {
  const { ownJobs } = useStrings();
  const session = useSession();
  if (session.status !== "user") return <LoginPrompt icon="briefcase" text={ownJobs.guestText} />;
  if (session.account.role !== "EMPLOYER") return <EmptyState icon="briefcase" title={ownJobs.employersOnlyTitle} text={ownJobs.employersOnly} />;
  return children;
}

export function useIsEmployer() {
  const session = useSession();
  return session.status === "user" && session.account.role === "EMPLOYER";
}
