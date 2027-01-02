import { size } from "@baito/tokens";
import { useRouter } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useSide, type Side } from "@/auth/side";
import { CountBadge } from "@/components/count-badge";
import { Icon } from "@/components/icon";
import type { IconName } from "@/components/icon-paths";
import { Text } from "@/components/text";
import { fill, useStrings, type Strings } from "@/i18n";
import { useMe } from "@/me/queries";
import { useUnreadCount } from "@/notifications/queries";
import { useTheme } from "@/theme/theme";

type Tab = { route: string; icon: IconName; side?: Side; label: (strings: Strings) => string };

/** All are registered; those of the other side are left out of the bar */
const tabs: Tab[] = [
  { route: "(home)", icon: "home", label: ({ tabs }) => tabs.discover },
  { route: "map", icon: "map", side: "SEEKER", label: ({ tabs }) => tabs.map },
  { route: "saved", icon: "heart", side: "SEEKER", label: ({ tabs }) => tabs.saved },
  { route: "applications", icon: "send", side: "SEEKER", label: ({ tabs }) => tabs.applications },
  { route: "my-jobs", icon: "briefcase", side: "EMPLOYER", label: ({ employerTabs }) => employerTabs.myJobs },
  { route: "post", icon: "plus", side: "EMPLOYER", label: ({ employerTabs }) => employerTabs.post },
  { route: "hiring", icon: "people", side: "EMPLOYER", label: ({ employerTabs }) => employerTabs.hiring },
  { route: "profile", icon: "person", label: ({ tabs }) => tabs.profile },
];

export default function TabsLayout() {
  const strings = useStrings();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const unread = useUnreadCount();
  const side = useSide();
  const router = useRouter();
  const me = useMe().data;
  const news: Record<string, number | undefined> = {
    profile: unread,
    "my-jobs": me?.newJobDecisions,
    hiring: me?.newApplications,
  };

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
      {tabs.map(({ route, label, icon, side: only }) => (
        <Tabs.Screen
          key={route}
          name={route}
          listeners={
            route === "post"
              ? {
                  // A form that is left again with "back", so it is above the tabs
                  tabPress: (event) => {
                    event.preventDefault();
                    router.push("/my-job/new");
                  },
                }
              : undefined
          }
          options={{
            title: label(strings),
            ...(only && only !== side ? { href: null } : {}),
            // The notifications are behind the profile
            tabBarAccessibilityLabel: news[route]
              ? `${label(strings)}. ${fill(strings.notifications.unread, { count: news[route] })}`
              : undefined,
            tabBarIcon: ({ focused }) => (
              <View>
                <Icon
                  name={icon}
                  color={focused ? colors.textLink : colors.textPlaceholder}
                  strokeWidth={focused ? 2.25 : 1.75}
                />
                {news[route] ? (
                  <View style={styles.badge}>
                    <CountBadge count={news[route]} />
                  </View>
                ) : null}
              </View>
            ),
            // The bar has a fixed height, so its labels grow only a little with the phone's text size
            tabBarLabel: ({ color }) => (
              <Text variant="caption" style={{ color }} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                {label(strings)}
              </Text>
            ),
          }}
        />
      ))}
    </Tabs>
  );
}

const styles = StyleSheet.create({ badge: { position: "absolute", top: -6, left: 14 } });
