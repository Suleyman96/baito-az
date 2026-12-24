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

// The phone knows nothing about where it is until a test says so
jest.mock("expo-location", () => ({
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: true })),
  requestForegroundPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: false })),
  getLastKnownPositionAsync: jest.fn(async () => null),
  getCurrentPositionAsync: jest.fn(async () => null),
}));

jest.mock("react-native-maps", () => {
  const { createElement, useImperativeHandle } = require("react");
  const { Pressable, View } = require("react-native");
  const animateToRegion = jest.fn();
  function MapView({ ref, children, onRegionChangeComplete }) {
    useImperativeHandle(ref, () => ({ animateToRegion }));
    return createElement(View, { testID: "map", onRegionChangeComplete }, children);
  }
  // Phones speak the title, not the label
  const Marker = ({ children, coordinate, onPress, title }) =>
    createElement(Pressable, { testID: "pin", accessibilityRole: "button", accessibilityLabel: title, coordinate, onPress }, children);
  const Callout = () => null;
  const Circle = ({ center, radius }) => createElement(View, { testID: "circle", center, radius });
  return { __esModule: true, default: MapView, Callout, Marker, Circle, animateToRegion };
});

// Push messages are off without a project id; tests that turn them on say what the phone answers
jest.mock("expo-notifications", () => {
  const listen = () => jest.fn(() => ({ remove: () => undefined }));
  return {
    AndroidImportance: { DEFAULT: 5 },
    getPermissionsAsync: jest.fn(),
    requestPermissionsAsync: jest.fn(),
    getExpoPushTokenAsync: jest.fn(),
    setNotificationChannelAsync: jest.fn(),
    setNotificationHandler: jest.fn(),
    addNotificationReceivedListener: listen(),
    addNotificationResponseReceivedListener: listen(),
    addPushTokenListener: listen(),
    getLastNotificationResponse: jest.fn(() => null),
    clearLastNotificationResponse: jest.fn(),
    setAutoServerRegistrationEnabledAsync: jest.fn(async () => undefined),
    unregisterForNotificationsAsync: jest.fn(async () => undefined),
    dismissAllNotificationsAsync: jest.fn(async () => undefined),
  };
});

jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn(async () => ({ canceled: true, assets: null })) }));

jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: jest.fn(async () => ({ canceled: true, assets: null })) }));

jest.mock("expo-image-manipulator", () => {
  const resize = jest.fn();
  let count = 0;
  const saveAsync = async () => ({ uri: `file:///cache/small-${++count}.jpg`, width: 1, height: 1 });
  return {
    SaveFormat: { JPEG: "jpeg" },
    ImageManipulator: { manipulate: () => ({ resize, renderAsync: async () => ({ saveAsync }) }) },
    resize,
  };
});

jest.mock("expo-file-system", () => {
  const upload = jest.fn(async () => ({ status: 200, body: "", headers: {} }));
  const deleteFile = jest.fn();
  class File {
    constructor(uri) {
      this.uri = uri;
      this.size = 1000;
    }
    upload(...input) {
      return upload(this.uri, ...input);
    }
    delete() {
      deleteFile(this.uri);
    }
  }
  return { File, UploadType: { BINARY_CONTENT: 0 }, upload, deleteFile };
});
