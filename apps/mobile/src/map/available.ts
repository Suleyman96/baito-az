import Constants, { ExecutionEnvironment } from "expo-constants";
import { Platform } from "react-native";

/** Expo Go brings its own Google key */
const inExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

/**
 * iPhones have Apple Maps. Android needs a Google key, which a build may lack (app.config.js): its map would stay
 * grey, so the app shows a list instead. A browser is only for a quick look while developing.
 */
export const hasMap =
  Platform.OS === "ios" ||
  (Platform.OS === "android" && (inExpoGo || Constants.expoConfig?.extra?.hasGoogleMapsKey === true));
