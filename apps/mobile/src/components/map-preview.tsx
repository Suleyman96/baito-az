import type { JobCard } from "@baito/contracts";
import { radius, size, spacing } from "@baito/tokens";
import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, Path, Pattern, Rect } from "react-native-svg";

import { useStrings } from "@/i18n";
import { useTheme } from "@/theme/theme";

import { PayAmount } from "./pay";

const pinPositions = [
  { left: "51%", top: "23%" },
  { left: "29%", top: "44%" },
  { left: "75%", top: "61%" },
  { left: "85%", top: "20%" },
] as const;

type MapPreviewProps = {
  jobs: JobCard[];
  onPress: () => void;
};

/** A drawing, not a real map: the pins only show pay until the map itself is built */
export function MapPreview({ jobs, onPress }: MapPreviewProps) {
  const strings = useStrings();
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={strings.discover.openMap}
      onPress={onPress}
      style={({ pressed }) => [styles.map, { backgroundColor: colors.mapLand }, pressed && styles.pressed]}
    >
      <Svg width="100%" height="100%" viewBox="20 245 360 195" preserveAspectRatio="xMidYMid slice">
        <Defs>
          <Pattern id="blocks" width={34} height={34} patternUnits="userSpaceOnUse">
            <Rect x={4} y={4} width={26} height={26} rx={5} fill={colors.mapBlock} />
          </Pattern>
        </Defs>
        <Rect width={400} height={792} fill="url(#blocks)" />
        <Path d="M300 410c26-14 70-4 72 30s-38 46-64 34-30-50-8-64z" fill={colors.mapPark} />
        <Path
          d="M60 0V590M200 0C205 300 200 450 210 580M345 0V540M0 250H400M0 405C150 395 260 375 400 335"
          stroke={colors.mapRoad}
          strokeWidth={4}
          fill="none"
        />
        <Path
          d="M0 330C100 322 200 302 400 262M115 0C135 200 158 380 150 600M262 0C252 150 242 300 272 566M0 470C120 452 250 432 400 384"
          stroke={colors.mapRoad}
          strokeWidth={10}
          fill="none"
        />
        <Circle cx={165} cy={385} r={17} fill={colors.actionPrimary} fillOpacity={0.18} />
        <Circle cx={165} cy={385} r={7} fill={colors.actionPrimary} stroke="#FFFFFF" strokeWidth={3} />
      </Svg>
      {pinPositions.map((position, index) => {
        const job = jobs[index];
        return (
          job && (
            <View key={job.id} style={[styles.anchor, position]}>
              <View style={[styles.pin, { backgroundColor: colors.surface }]}>
                <PayAmount job={job} variant="small" numberOfLines={1} maxFontSizeMultiplier={1.2} />
              </View>
            </View>
          )
        );
      })}
    </Pressable>
  );
}

const pinAreaWidth = 140;

const styles = StyleSheet.create({
  map: { height: 190, borderRadius: radius.card, overflow: "hidden" },
  pressed: { opacity: 0.8 },
  // A box centred on the point, so the pin stays centred whatever its width
  anchor: {
    position: "absolute",
    width: pinAreaWidth,
    height: size.touchTarget,
    marginLeft: -pinAreaWidth / 2,
    marginTop: -size.touchTarget / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  pin: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
    boxShadow: "0 3px 10px rgba(11, 27, 51, 0.2)",
  },
});
