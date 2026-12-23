import * as SecureStore from "expo-secure-store";

const options: SecureStore.SecureStoreOptions = {
  // Not copied to another phone with a backup
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

/** The iPhone's Keychain or Android's Keystore: the only place where the login token is kept */
export const secureStorage = {
  read: (key: string): Promise<string | null> => SecureStore.getItemAsync(key, options),
  write: (key: string, value: string): Promise<void> => SecureStore.setItemAsync(key, value, options),
  remove: (key: string): Promise<void> => SecureStore.deleteItemAsync(key, options),
};
