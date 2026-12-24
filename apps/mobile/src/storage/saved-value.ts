import AsyncStorage from "@react-native-async-storage/async-storage";
import type { z } from "zod";

import { createStore, type Store } from "./store";

export type SavedValue<Value> = Store<Value> & {
  /** Reads what the phone has kept; called once when the app starts */
  load: () => Promise<void>;
};

/**
 * A small setting kept on the phone in plain text, so never anything secret. Failing to read or write it
 * costs the user only that setting, so it is not reported.
 */
export function createSavedValue<Value>(key: string, schema: z.ZodType<Value>, initial: Value): SavedValue<Value> {
  const store = createStore(initial);
  return {
    ...store,
    async load() {
      const text = await AsyncStorage.getItem(key).catch(() => null);
      if (text === null) return;
      try {
        store.set(schema.parse(JSON.parse(text)));
      } catch {
        // Written by another version of the app
      }
    },
    set(value) {
      store.set(value);
      AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => undefined);
    },
  };
}
