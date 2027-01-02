import { useFocusEffect } from "expo-router";
import { useCallback } from "react";

import { createStore } from "@/storage/store";

/** The user whose conversation is on the screen, so that the phone does not announce what is being read */
export const chatOnScreen = createStore<string | null>(null);

export function useChatOnScreen(userId: string) {
  useFocusEffect(
    useCallback(() => {
      chatOnScreen.set(userId);
      return () => chatOnScreen.set(null);
    }, [userId]),
  );
}
