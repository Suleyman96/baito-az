/* global jest */

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

jest.mock("expo-secure-store", () => {
  const values = new Map();
  return {
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: "whenUnlockedThisDeviceOnly",
    getItemAsync: jest.fn(async (key) => values.get(key) ?? null),
    setItemAsync: jest.fn(async (key, value) => void values.set(key, value)),
    deleteItemAsync: jest.fn(async (key) => void values.delete(key)),
  };
});

jest.mock("expo-network", () => ({
  NetworkStateType: { NONE: "NONE", WIFI: "WIFI" },
  getNetworkStateAsync: jest.fn(async () => ({ type: "WIFI" })),
  addNetworkStateListener: jest.fn(() => ({ remove: () => undefined })),
}));

jest.mock("expo-device", () => ({ modelName: "iPhone 15" }));

jest.mock("expo-localization", () => {
  const getLocales = jest.fn(() => [{ languageCode: "az" }]);
  return { getLocales, useLocales: getLocales };
});
