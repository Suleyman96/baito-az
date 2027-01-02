import { View } from "react-native";

import { useShownError } from "./reveal-error";
import { Text } from "./text";

/** Under a field: what is wrong with it, or else a hint */
export function FormNote({ hint, error }: { hint?: string; error?: string }) {
  if (error) return <ErrorNote error={error} />;
  return hint ? (
    <Text variant="small" color="textSecondary">
      {hint}
    </Text>
  ) : null;
}

function ErrorNote({ error }: { error: string }) {
  return (
    <View ref={useShownError()} collapsable={false}>
      <Text variant="small" color="textError" accessibilityRole="alert">
        {error}
      </Text>
    </View>
  );
}
