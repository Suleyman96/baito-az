import { useRouter } from "expo-router";
import type { ReactNode } from "react";

import { EmptyState } from "@/components/empty-state";
import type { IconName } from "@/components/icon-paths";
import { LoginPrompt } from "@/components/login-prompt";
import { Screen } from "@/components/screen";
import { useStrings } from "@/i18n";

import { useIsEmployer } from "./seeker-only";
import { useSession } from "./session";

type EmployerOnlyProps = {
  title: string;
  icon: IconName;
  guestText: string;
  /** A tab has nothing to go back to */ tab?: boolean;
  children: ReactNode;
};

/** Around the screens of employers: guests are asked to log in, and job seekers hear that it is not for them */
export function EmployerOnly({ title, icon, guestText, tab = false, children }: EmployerOnlyProps) {
  const { fieldErrors, browseJobs } = useStrings();
  const router = useRouter();
  const isUser = useSession().status === "user";
  if (useIsEmployer()) return children;
  return (
    <Screen back={!tab} title={title}>
      {isUser ? (
        <EmptyState
          icon={icon}
          title={fieldErrors.employersOnly}
          action={{ label: browseJobs, onPress: () => router.dismissTo("/") }}
        />
      ) : (
        <LoginPrompt icon={icon} text={guestText} />
      )}
    </Screen>
  );
}
