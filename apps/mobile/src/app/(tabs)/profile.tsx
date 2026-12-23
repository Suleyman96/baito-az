import { useRouter } from "expo-router";

import { EmptyState } from "@/components/empty-state";
import { Screen } from "@/components/screen";
import { useStrings } from "@/i18n";

export default function ProfileScreen() {
  const strings = useStrings();
  const router = useRouter();
  return (
    <Screen title={strings.profile.title}>
      <EmptyState
        icon="person"
        title={strings.profile.emptyTitle}
        text={strings.profile.emptyText}
        action={{ label: strings.browseJobs, onPress: () => router.navigate("/") }}
      />
    </Screen>
  );
}
