import { size } from "@baito/tokens";
import { Tabs } from "expo-router/js-tabs";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CountBadge } from "@/components/count-badge";
import { Icon } from "@/components/icon";
import type { IconName } from "@/components/icon-paths";
import { Text } from "@/components/text";
import { fill, useStrings, type Strings } from "@/i18n";
import { useUnreadCount } from "@/notifications/queries";
import { useTheme } from "@/theme/theme";

const tabs: { route: string; label: keyof Strings["tabs"]; icon: IconName }[] = [
  { route: "(home)", label: "discover", icon: "home" },
  { route: "map", label: "map", icon: "map" },
  { route: "saved", label: "saved", icon: "heart" },
  { route: "applications", label: "applications", icon: "send" },
  { route: "profile", label: "profile", icon: "person" },
];

export default function TabsLayout() {
  const strings = useStrings();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const unread = useUnreadCount();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.textLink,
        tabBarInactiveTintColor: colors.textPlaceholder,
        tabBarLabelPosition: "below-icon",
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          height: size.tabBar + 6 + insets.bottom,
          paddingTop: 4,
          backgroundColor: colors.background,
          borderTopColor: colors.borderSubtle,
        },
      }}
    >
      {tabs.map(({ route, label, icon }) => (
        <Tabs.Screen
          key={route}
          name={route}
          options={{
            title: strings.tabs[label],
            // The notifications are behind the profile
            tabBarAccessibilityLabel:
              route === "profile" && unread > 0
                ? `${strings.tabs[label]}. ${fill(strings.notifications.unread, { count: unread })}`
                : undefined,
            tabBarIcon: ({ focused }) => (
              <View>
                <Icon
                  name={icon}
                  color={focused ? colors.textLink : colors.textPlaceholder}
                  strokeWidth={focused ? 2.25 : 1.75}
                />
                {route === "profile" && (
                  <View style={styles.badge}>
                    <CountBadge count={unread} />
                  </View>
                )}
              </View>
            ),
            // The bar has a fixed height, so its labels grow only a little with the phone's text size
            tabBarLabel: ({ color }) => (
              <Text variant="caption" style={{ color }} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                {strings.tabs[label]}
              </Text>
            ),
          }}
        />
      ))}
    </Tabs>
  );
}

const styles = StyleSheet.create({ badge: { position: "absolute", top: -6, left: 14 } });
