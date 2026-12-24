import Constants from "expo-constants";
import { Platform } from "react-native";

export const websiteUrl = "https://baito.work";

/** In development requests go to Metro, which passes them on to the website's server (metro.config.js) */
function developmentUrl(): string {
  return Platform.OS === "web" ? "" : `http://${Constants.expoConfig?.hostUri ?? "localhost:8081"}`;
}

export const apiUrl = __DEV__ ? developmentUrl() : websiteUrl;

export const appVersion = Constants.expoConfig?.version ?? "0.0.0";
export const appPlatform = Platform.OS === "android" ? "android" : "ios";

/** The App Store address needs the number Apple gives the app when it is first registered */
export const storeUrl: string | null = Platform.select({
  android: `https://play.google.com/store/apps/details?id=${Constants.expoConfig?.android?.package}`,
  default: null,
});
