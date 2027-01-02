import { size, spacing } from "@baito/tokens";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";

import { errorText } from "@/api/errors";
import type { OwnNotification } from "@/api/responses";
import { useSession } from "@/auth/session";
import { useSide } from "@/auth/side";
import { useSideTexts } from "@/auth/side-texts";
import { Button } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { Icon } from "@/components/icon";
import { LoginPrompt } from "@/components/login-prompt";
import { PagedScreen } from "@/components/paged-screen";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { fill, useStrings } from "@/i18n";
import { formatMoment } from "@/jobs/format-job";
import {
  notificationIcon,
  notificationScreen,
  notificationText,
  openNotificationScreen,
} from "@/notifications/describe";
import { useNotifications, useReadNotifications, useUnreadCount } from "@/notifications/queries";
import { PushPrompt } from "@/push/push-prompt";
import { useTheme } from "@/theme/theme";

export default function NotificationsScreen() {
  const { notifications } = useStrings();
  return useSession().status === "user" ? (
    <Notifications />
  ) : (
    <Screen back title={notifications.title}>
      <LoginPrompt icon="bell" text={notifications.guestText} />
    </Screen>
  );
}

function Notifications() {
  const strings = useStrings();
  const { notifications: texts } = strings;
  const router = useRouter();
  const unread = useUnreadCount();
  const read = useReadNotifications();
  const side = useSide();
  const { notifications: emptyText } = useSideTexts();

  function open({ id, type, job, application, read: wasRead }: OwnNotification) {
    if (!wasRead) read.mutate({ ids: [id] });
    const target = notificationScreen(type, job?.id, { side, applicationId: application?.id });
    if (target) openNotificationScreen(router, target);
  }

  return (
    <PagedScreen
      back
      title={texts.title}
      list={useNotifications()}
      header={
        <View style={styles.header}>
          {unread > 0 && (
            <View style={styles.unread}>
              <Text variant="small" color="textSecondary">
                {fill(texts.unread, { count: unread })}
              </Text>
              <Button variant="link" label={texts.readAll} onPress={() => read.mutate({ all: true })} />
            </View>
          )}
          {read.error && (
            <Text variant="small" color="textError" accessibilityRole="alert">
              {errorText(read.error, strings)}
            </Text>
          )}
          <PushPrompt />
        </View>
      }
      keyOf={({ id }) => id}
      renderItem={(notification) => <NotificationRow notification={notification} onPress={() => open(notification)} />}
      empty={<EmptyState icon="bell" title={texts.emptyTitle} text={emptyText} />}
    />
  );
}

function NotificationRow({ notification, onPress }: { notification: OwnNotification; onPress: () => void }) {
  const strings = useStrings();
  const { colors } = useTheme();
  const { type, job, createdAt, read } = notification;
  const text = notificationText(notification, strings);
  const details = [job?.title, formatMoment(createdAt, strings)].filter(Boolean).join(" · ");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[!read && strings.offers.new, text, details].filter(Boolean).join(". ")}
      onPress={onPress}
      style={({ pressed }) => [styles.row, { borderBottomColor: colors.borderSubtle }, pressed && styles.pressed]}
    >
      <Icon name={notificationIcon(type)} size={24} color={read ? colors.textSecondary : colors.textLink} />
      <View style={styles.texts}>
        <Text weight={read ? "500" : "700"}>{text}</Text>
        <Text variant="small" color="textSecondary">
          {details}
        </Text>
      </View>
      {!read && <View style={[styles.dot, { backgroundColor: colors.actionPrimary }]} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.xs, marginTop: spacing.xs, marginBottom: spacing.xs },
  unread: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: spacing.md,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: size.touchTarget + spacing.xl,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
  },
  texts: { flex: 1, gap: 2 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  pressed: { opacity: 0.6 },
});
