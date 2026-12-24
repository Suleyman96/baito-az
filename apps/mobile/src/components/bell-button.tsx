import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";

import { fill, useStrings } from "@/i18n";
import { useUnreadCount } from "@/notifications/queries";
import { useTheme } from "@/theme/theme";

import { CountBadge } from "./count-badge";
import { IconButton } from "./icon-button";

/** Opens the notifications, and shows how many are unread */
export function BellButton() {
  const { notifications } = useStrings();
  const router = useRouter();
  const { colors } = useTheme();
  const unread = useUnreadCount();
  return (
    <View>
      <IconButton
        icon="bell"
        label={
          unread > 0 ? `${notifications.title}. ${fill(notifications.unread, { count: unread })}` : notifications.title
        }
        color={colors.textPrimary}
        onPress={() => router.push("/notifications")}
      />
      <View style={styles.badge} pointerEvents="none">
        <CountBadge count={unread} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ badge: { position: "absolute", top: 1, right: 0 } });
