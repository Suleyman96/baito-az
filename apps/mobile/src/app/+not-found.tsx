import { useRouter } from "expo-router";

import { useSideTexts } from "@/auth/side-texts";
import { EmptyState } from "@/components/empty-state";
import { Screen } from "@/components/screen";
import { useStrings } from "@/i18n";

export default function NotFoundScreen() {
  const strings = useStrings();
  const { browse } = useSideTexts();
  const router = useRouter();
  return (
    <Screen>
      <EmptyState
        icon="search"
        title={strings.pageNotFound}
        text={strings.pageNotFoundHint}
        action={{ label: browse, onPress: () => router.replace("/") }}
      />
    </Screen>
  );
}
