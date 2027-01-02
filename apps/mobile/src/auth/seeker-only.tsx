import { Redirect, useRouter, type Href } from "expo-router";
import type { ReactNode } from "react";

import { EmptyState } from "@/components/empty-state";
import { Screen } from "@/components/screen";
import { useStrings } from "@/i18n";

import { useSession } from "./session";

export function useIsEmployer() {
  const session = useSession();
  return session.status === "user" && session.account.role === "EMPLOYER";
}

type SeekerOnlyProps = {
  /** The employers' own screen for the same thing. Without one they are told that the page is not for them */
  instead?: Href;
  children: ReactNode;
};

/**
 * Around the screens of job seekers. An employer can still get there, by a link or by logging in where a guest wanted
 * to apply, and the server refuses everything these screens ask for
 */
export function SeekerOnly({ instead, children }: SeekerOnlyProps) {
  const { company } = useStrings();
  const router = useRouter();
  if (!useIsEmployer()) return children;
  if (instead) return <Redirect href={instead} />;
  return (
    <Screen back>
      <EmptyState
        icon="person"
        title={company.seekersOnly}
        text={company.seekersOnlyText}
        action={{ label: company.browseWorkers, onPress: () => router.dismissTo("/") }}
      />
    </Screen>
  );
}
