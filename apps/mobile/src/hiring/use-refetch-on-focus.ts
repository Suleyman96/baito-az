import { useFocusEffect } from "expo-router";
import { useCallback } from "react";

/** A tab stays open behind the others, so coming back to it does not load its list again by itself */
export function useRefetchOnFocus(refetch: () => unknown) {
  useFocusEffect(useCallback(() => void refetch(), [refetch]));
}
