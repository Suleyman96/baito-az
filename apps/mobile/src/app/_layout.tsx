import { useFonts } from "expo-font";
import { DarkTheme, DefaultTheme, SplashScreen, Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo } from "react";

import { LanguageProvider } from "@/i18n";
import { SavedJobsProvider } from "@/jobs/saved-jobs";
import { fontFiles } from "@/theme/fonts";
import { useTheme } from "@/theme/theme";

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontFiles);
  // Without its font the app is still usable, in the phone's own one
  const ready = fontsLoaded || fontError !== null;

  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);

  if (!ready) return null;

  return (
    <LanguageProvider>
      <SavedJobsProvider>
        <Navigation />
      </SavedJobsProvider>
    </LanguageProvider>
  );
}

function Navigation() {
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
    </ThemeProvider>
  );
}
