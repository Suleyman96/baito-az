const values = new Map<string, string>();

/** A browser has no secure storage, so while developing there the login lasts until the page is reloaded */
export const secureStorage = {
  read: async (key: string): Promise<string | null> => values.get(key) ?? null,
  write: async (key: string, value: string): Promise<void> => void values.set(key, value),
  remove: async (key: string): Promise<void> => void values.delete(key),
};
