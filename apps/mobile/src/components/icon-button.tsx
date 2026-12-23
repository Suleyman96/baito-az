import { size } from "@baito/tokens";
import { Pressable, StyleSheet, type PressableProps } from "react-native";

import { useTheme } from "@/theme/theme";

import { Icon } from "./icon";
import type { IconName } from "./icon-paths";

type IconButtonProps = Omit<PressableProps, "children" | "style"> & {
  icon: IconName;
  label: string;
  /** A round background, for buttons on top of a coloured area */
  raised?: boolean;
  color?: string;
  filled?: boolean;
};

export function IconButton({ icon, label, raised = false, color, filled, ...props }: IconButtonProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.button,
        raised && { backgroundColor: colors.surface },
        pressed && styles.pressed,
      ]}
      {...props}
    >
      <Icon name={icon} size={22} color={color} filled={filled} strokeWidth={1.9} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: size.touchTarget,
    height: size.touchTarget,
    borderRadius: size.touchTarget / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.6 },
});
