import { Linking } from "react-native";

import { storeUrl } from "@/api/config";
import { useStrings } from "@/i18n";

import { EmptyState } from "./empty-state";
import { Screen } from "./screen";

/** In place of the whole app: the server no longer understands this version */
export function UpdateRequired() {
  const { updateRequired } = useStrings();
  const openStore = (url: string) => ({ label: updateRequired.button, onPress: () => Linking.openURL(url) });
  return (
    <Screen>
      <EmptyState
        icon="alert"
        title={updateRequired.title}
        text={updateRequired.text}
        action={storeUrl ? openStore(storeUrl) : undefined}
      />
    </Screen>
  );
}
