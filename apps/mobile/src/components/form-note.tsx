import { Text } from "./text";

/** Under a field: what is wrong with it, or else a hint */
export function FormNote({ hint, error }: { hint?: string; error?: string }) {
  if (error) {
    return (
      <Text variant="small" color="textError" accessibilityRole="alert">
        {error}
      </Text>
    );
  }
  return hint ? (
    <Text variant="small" color="textSecondary">
      {hint}
    </Text>
  ) : null;
}
