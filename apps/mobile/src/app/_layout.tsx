import { QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { DarkTheme, DefaultTheme, SplashScreen, Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";

import { createQueryClient, useQueryLifecycle } from "@/api/query-client";
import { useUpdateRequired } from "@/api/update-required";
import { restoreSession } from "@/auth/session";
import { visitorSide } from "@/auth/side";
import { UpdateRequired } from "@/components/update-required";
import { chosenLanguage, LanguageProvider } from "@/i18n";
import { savedArea } from "@/jobs/area";
import { savedConfig } from "@/jobs/queries";
import { recentSearches } from "@/jobs/recent-searches";
import { useLocationRefresh } from "@/location/use-location-refresh";
import { usePush } from "@/push/use-push";
import { fontFiles } from "@/theme/fonts";
import { useTheme } from "@/theme/theme";

SplashScreen.preventAutoHideAsync();

// The app starts with the tabs, not with the first group of the alphabet, and a link to a job has them behind it
export const unstable_settings = { anchor: "(tabs)" };

/** What the phone has kept, read before the first screen so that nothing jumps when it arrives */
const readSavedData = () =>
  Promise.all([restoreSession(), chosenLanguage.load(), visitorSide.load(), savedArea.load(), savedConfig.load(), recentSearches.load()]);

export default function RootLayout() {
  const [queryClient] = useState(createQueryClient);
  const [dataRead, setDataRead] = useState(false);
  const [fontsLoaded, fontError] = useFonts(fontFiles);
  // Without its font the app is still usable, in the phone's own one
  const ready = dataRead && (fontsLoaded || fontError !== null);

  useEffect(() => {
    readSavedData().finally(() => setDataRead(true));
  }, []);

  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);

  if (!ready) return null;

  return (
    <LanguageProvider>
      <QueryClientProvider client={queryClient}>
        <Navigation />
      </QueryClientProvider>
    </LanguageProvider>
  );
}

function Navigation() {
  useQueryLifecycle();
  useLocationRefresh();
  usePush();
  const updateRequired = useUpdateRequired();
  const { mode, colors } = useTheme();
  const navigationTheme = useMemo(() => {
    const base = mode === "dark" ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: colors.actionPrimary,
        background: colors.background,
        card: colors.surface,
        text: colors.textPrimary,
        border: colors.borderSubtle,
      },
    };
  }, [mode, colors]);

  return (
    <ThemeProvider value={navigationTheme}>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false }} />
      {updateRequired && (
        // Over the navigation rather than instead of it, which expo-router needs to stay mounted
        <View style={StyleSheet.absoluteFill}>
          <UpdateRequired />
        </View>
      )}
    </ThemeProvider>
  );
}
