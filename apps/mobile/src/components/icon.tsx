import { categories, size as sizes, type CategoryName } from "@baito/tokens";
import Svg, { Path } from "react-native-svg";

import { useTheme } from "@/theme/theme";

import { iconPaths, type IconName } from "./icon-paths";

type IconProps = {
  size?: number;
  color?: string;
  strokeWidth?: number;
  filled?: boolean;
} & ({ name: IconName; category?: never } | { category: CategoryName; name?: never });

/** Decorative: hidden from screen readers, so the control around it needs a label */
export function Icon({ name, category, size = sizes.icon, color, strokeWidth = 1.75, filled = false }: IconProps) {
  const theme = useTheme();
  const stroke = color ?? theme.colors.icon;

  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? stroke : "none"}
      stroke={stroke}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <Path d={category ? categories[category].icon : iconPaths[name]} />
    </Svg>
  );
}
