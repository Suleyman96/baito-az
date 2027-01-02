import { radius, size, spacing } from "@baito/tokens";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { ChatsButton } from "@/chats/chats-button";
import { AreaSheet } from "@/components/area-sheet";
import { BellButton } from "@/components/bell-button";
import { Icon } from "@/components/icon";
import { Logo } from "@/components/logo";
import { Text } from "@/components/text";
import { fill, useStrings } from "@/i18n";
import { savedArea } from "@/jobs/area";
import { useDistrictName } from "@/jobs/queries";
import { useStore } from "@/storage/store";
import { useTheme } from "@/theme/theme";

/** Above either home. `withArea`: the district whose jobs are shown can be chosen */
export function TopBar({ withArea = false }: { withArea?: boolean }) {
  return (
    <View style={styles.topBar}>
      <Logo />
      <View style={styles.topBarEnd}>
        {withArea && <AreaButton />}
        <ChatsButton />
        <BellButton />
      </View>
    </View>
  );
}

function AreaButton() {
  const { discover } = useStrings();
  const { colors } = useTheme();
  const districtName = useDistrictName();
  const area = useStore(savedArea);
  const [choosing, setChoosing] = useState(false);
  const areaName = area ? districtName(area) : discover.wholeCountry;

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={fill(discover.area, { name: areaName })}
        onPress={() => setChoosing(true)}
        style={({ pressed }) => [styles.area, { backgroundColor: colors.surfaceMuted }, pressed && styles.pressed]}
      >
        <Icon name="pin" size={17} color={colors.textLink} strokeWidth={2} />
        <Text variant="small" weight="700" numberOfLines={1} maxFontSizeMultiplier={1.2} style={styles.areaName}>
          {area ? areaName : discover.chooseArea}
        </Text>
      </Pressable>
      <AreaSheet visible={choosing} onClose={() => setChoosing(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.xs },
  topBarEnd: { flexDirection: "row", alignItems: "center", flexShrink: 1, gap: spacing.xxs, marginRight: -11 },
  area: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 1,
    gap: 6,
    minHeight: size.touchTarget,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.full,
  },
  areaName: { flexShrink: 1 },
  pressed: { opacity: 0.7 },
});
