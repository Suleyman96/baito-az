import type { Me } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { logOut } from "@/auth/actions";
import type { Account } from "@/auth/session";
import { Button } from "@/components/button";
import { ConfirmSheet } from "@/components/confirm-sheet";
import { LanguageRow } from "@/components/language-row";
import { MenuRow } from "@/components/menu-row";
import { Text } from "@/components/text";
import { useStrings } from "@/i18n";
import { ConfirmPhoneNotice } from "@/phone-code/confirm-phone-notice";

import { Avatar } from "./avatar";

// What the profiles of job seekers and of employers have in common

type AccountHeadProps = {
  /** What the phone kept from the login, until the server answers */
  account: Account;
  me: Me | undefined;
};

/** Who is logged in, with the way to change it */
export function AccountHead({ account, me }: AccountHeadProps) {
  const { profile } = useStrings();
  const router = useRouter();
  const { name, email, phone } = me ?? account;
  const contacts = [email, phone].filter(Boolean).join(" · ");
  return (
    <>
      <View style={styles.person}>
        <Avatar name={name} image={me?.avatar} />
        <View style={styles.names}>
          <Text variant="title" accessibilityRole="header">
            {name}
          </Text>
          <Text variant="small" color="textSecondary">
            {contacts}
          </Text>
        </View>
      </View>
      <View style={styles.edit}>
        <Button variant="quiet" label={profile.edit} onPress={() => router.push("/account")} />
      </View>
      {me && <ConfirmPhoneNotice me={me} />}
    </>
  );
}

/** The rows that lead to everything else of the account. Those of one side only are the children */
export function AccountMenu({ me, children }: { me: Me | undefined; children: ReactNode }) {
  const { profile, notifications, chats, reviews, whatsapp, deleteAccount } = useStrings();
  const router = useRouter();
  return (
    <>
      <Text variant="title" accessibilityRole="header" style={styles.section}>
        {profile.account}
      </Text>
      <MenuRow
        icon="bell"
        label={notifications.title}
        count={me?.unreadNotifications}
        countLabel={notifications.unread}
        onPress={() => router.push("/notifications")}
      />
      <MenuRow
        icon="chat"
        label={chats.title}
        count={me?.unreadChats}
        countLabel={chats.unread}
        onPress={() => router.push("/chats")}
      />
      {children}
      <MenuRow icon="star" label={reviews.title} onPress={() => router.push("/reviews")} />
      <MenuRow icon="call" label={whatsapp.title} onPress={() => router.push("/whatsapp")} />
      <MenuRow icon="phone" label={profile.devices} onPress={() => router.push("/devices")} />
      <LanguageRow />
      <LogOutRow />
      <MenuRow icon="trash" label={deleteAccount.title} onPress={() => router.push("/delete-account")} />
    </>
  );
}

function LogOutRow() {
  const { profile } = useStrings();
  const [confirming, setConfirming] = useState(false);
  const leaving = useMutation({ mutationFn: logOut });
  return (
    <>
      <MenuRow icon="logOut" label={profile.logOut} onPress={() => setConfirming(true)} />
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

const styles = StyleSheet.create({
  person: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginTop: spacing.lg },
  names: { flex: 1, gap: 2 },
  edit: { marginTop: spacing.md },
  section: { marginTop: spacing.xxl, marginBottom: spacing.xs },
});
