import { radius, size, spacing } from "@baito/tokens";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";

import { logOut } from "@/auth/actions";
import { useSession, type Account } from "@/auth/session";
import { ConfirmSheet } from "@/components/confirm-sheet";
import { Icon } from "@/components/icon";
import type { IconName } from "@/components/icon-paths";
import { LoginPrompt } from "@/components/login-prompt";
import { LoadProblem } from "@/components/problem";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { useStrings } from "@/i18n";
import { useMe } from "@/me/queries";
import { ResumeField } from "@/me/resume-field";
import { useTheme } from "@/theme/theme";

export default function ProfileScreen() {
  const { profile, auth } = useStrings();
  const session = useSession();
  return (
    <Screen title={profile.title}>
      {session.status === "user" ? (
        <AccountDetails account={session.account} />
      ) : (
        <>
          <LoginPrompt icon="person" title={profile.guestTitle} text={profile.guestText} />
          <Text variant="small" color="textSecondary" style={styles.employers}>
            {auth.employerHint}
          </Text>
        </>
      )}
    </Screen>
  );
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => [...word][0] ?? "")
    .join("")
    .toUpperCase();

function AccountDetails({ account }: { account: Account }) {
  const { profile, resume } = useStrings();
  const router = useRouter();
  const { colors } = useTheme();
  const [confirming, setConfirming] = useState(false);
  const leaving = useMutation({ mutationFn: logOut });
  const me = useMe();
  // Until the server answers: what the phone kept from the login
  const { name, email, phone } = me.data ?? account;
  const avatar = me.data?.avatar;
  const contacts = [email, phone].filter(Boolean).join(" · ");

  return (
    <>
      <View style={styles.person}>
        <View style={[styles.initials, { backgroundColor: colors.statusNewBackground }]}>
          {avatar ? (
            <Image source={{ uri: avatar.url }} style={styles.avatar} />
          ) : (
            <Text variant="title" color="statusNewText" maxFontSizeMultiplier={1.2} aria-hidden>
              {initials(name)}
            </Text>
          )}
        </View>
        <View style={styles.names}>
          <Text variant="title" accessibilityRole="header">
            {name}
          </Text>
          <Text variant="small" color="textSecondary">
            {contacts}
          </Text>
        </View>
      </View>
      <Text variant="title" accessibilityRole="header" style={styles.section}>
        {resume.title}
      </Text>
      {me.data ? (
        <ResumeField resume={me.data.resume} hint={resume.hint} />
      ) : (
        <LoadProblem error={me.error} loading={me.isLoading} onRetry={me.refetch} />
      )}
      <Text color="textSecondary" style={styles.soon}>
        {profile.comingSoon}
      </Text>
      <Text variant="title" accessibilityRole="header" style={styles.section}>
        {profile.account}
      </Text>
      <Row icon="phone" label={profile.devices} onPress={() => router.push("/devices")} />
      <Row icon="logOut" label={profile.logOut} onPress={() => setConfirming(true)} />
      <ConfirmSheet
        visible={confirming}
        title={profile.logOutTitle}
        text={profile.logOutText}
        confirmLabel={profile.logOut}
        busy={leaving.isPending}
        onConfirm={() => leaving.mutate()}
        onClose={() => setConfirming(false)}
      />
    </>
  );
}

function Row({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.row, { borderBottomColor: colors.borderSubtle }, pressed && styles.pressed]}
    >
      <Icon name={icon} size={22} />
      <Text weight="600" style={styles.rowLabel}>
        {label}
      </Text>
      <Icon name="chevron" size={20} color={colors.textPlaceholder} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  employers: { textAlign: "center", marginTop: spacing.md },
  person: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginTop: spacing.lg },
  initials: { width: 68, height: 68, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
  avatar: { width: 68, height: 68, borderRadius: radius.full },
  names: { flex: 1, gap: 2 },
  soon: { marginTop: spacing.lg },
  section: { marginTop: spacing.xxl, marginBottom: spacing.xs },
  row: {
    minHeight: size.touchTarget + 12,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
  },
  rowLabel: { flex: 1 },
  pressed: { opacity: 0.6 },
});
