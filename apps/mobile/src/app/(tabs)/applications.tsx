import { useRouter } from "expo-router";

import { useSession } from "@/auth/session";
import { EmptyState } from "@/components/empty-state";
import { LoginPrompt } from "@/components/login-prompt";
import { Screen } from "@/components/screen";
import { useStrings } from "@/i18n";

export default function ApplicationsScreen() {
  const strings = useStrings();
  const router = useRouter();
  const session = useSession();
  return (
    <Screen title={strings.applications.title}>
      {session.status === "user" ? (
        <EmptyState
          icon="send"
          title={strings.applications.emptyTitle}
          text={strings.applications.emptyText}
          action={{ label: strings.browseJobs, onPress: () => router.navigate("/") }}
        />
      ) : (
        <LoginPrompt icon="send" text={strings.applications.guestText} />
      )}
    </Screen>
  );
}
