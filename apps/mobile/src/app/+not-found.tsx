import { useRouter } from "expo-router";

import { EmptyState } from "@/components/empty-state";
import { Screen } from "@/components/screen";
import { useStrings } from "@/i18n";

export default function NotFoundScreen() {
  const strings = useStrings();
  const router = useRouter();
  return (
    <Screen>
      <EmptyState
        icon="search"
        title={strings.pageNotFound}
        text={strings.pageNotFoundHint}
        action={{ label: strings.browseJobs, onPress: () => router.replace("/") }}
      />
    </Screen>
  );
}
