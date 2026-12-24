import { Stack } from "expo-router";

// With a link straight to the search, back leads to the home screen
export const unstable_settings = { anchor: "index" };

export default function HomeLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
