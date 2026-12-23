import { useRouter } from "expo-router";

import { EmptyState } from "@/components/empty-state";
import { Screen } from "@/components/screen";
import { useStrings } from "@/i18n";

export default function ApplicationsScreen() {
  const strings = useStrings();
  const router = useRouter();
  return (
    <Screen title={strings.applications.title}>
      <EmptyState
        icon="send"
        title={strings.applications.emptyTitle}
        text={strings.applications.emptyText}
        action={{ label: strings.browseJobs, onPress: () => router.navigate("/") }}
      />
    </Screen>
  );
}
