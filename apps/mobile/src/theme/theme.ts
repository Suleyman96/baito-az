import { categories, colors, type CategoryName, type ColorMode, type ColorName } from "@baito/tokens";
import { useColorScheme } from "react-native";

type Theme = {
  mode: ColorMode;
  colors: Record<ColorName, string>;
  category: (name: CategoryName) => { background: string; foreground: string };
};

function createTheme(mode: ColorMode): Theme {
  return { mode, colors: colors[mode], category: (name) => categories[name][mode] };
}

const themes = { light: createTheme("light"), dark: createTheme("dark") };

/** The colours for the phone's current light or dark setting */
export function useTheme(): Theme {
  return themes[useColorScheme() === "dark" ? "dark" : "light"];
}
