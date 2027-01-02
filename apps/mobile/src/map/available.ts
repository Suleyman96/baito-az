import Constants, { ExecutionEnvironment } from "expo-constants";
import { Platform } from "react-native";

/** Expo Go has Apple's map for iPhones, but not the library of the Android map */
const inExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

/** Without a map the app shows a list instead. A browser is only for a quick look while developing */
export const hasMap = Platform.OS === "ios" || (Platform.OS === "android" && !inExpoGo);
