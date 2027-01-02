import { spacing } from "@baito/tokens";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { logOut } from "@/auth/actions";
import { useSession, type Account } from "@/auth/session";
import { Button } from "@/components/button";
import { ConfirmSheet } from "@/components/confirm-sheet";
import { LanguageRow } from "@/components/language-row";
import { LoginPrompt } from "@/components/login-prompt";
import { MenuRow } from "@/components/menu-row";
import { LoadProblem } from "@/components/problem";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { useStrings } from "@/i18n";
import { Avatar } from "@/me/avatar";
import { useMe } from "@/me/queries";
import { ResumeField } from "@/me/resume-field";
import { WorkProfileCard } from "@/me/work-profile-card";
import { ConfirmPhoneNotice } from "@/phone-code/confirm-phone-notice";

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
          <View style={styles.section}>
            <LanguageRow />
          </View>
        </>
      )}
    </Screen>
  );
}

function AccountDetails({ account }: { account: Account }) {
  const { profile, resume, notifications, offers, reviews, deleteAccount, chats, work, alerts, whatsapp } = useStrings();
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const leaving = useMutation({ mutationFn: logOut });
  const me = useMe();
  // Until the server answers: what the phone kept from the login
  const { name, email, phone } = me.data ?? account;
  const contacts = [email, phone].filter(Boolean).join(" · ");

  return (
    <>
      <View style={styles.person}>
        <Avatar name={name} image={me.data?.avatar} />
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
      {me.data && <ConfirmPhoneNotice me={me.data} />}
      {me.data ? (
        <>
          <Text variant="title" accessibilityRole="header" style={styles.section}>
            {profile.work}
          </Text>
          <WorkProfileCard profile={me.data.workerProfile} onEdit={() => router.push("/work-profile")} />
          <Text variant="title" accessibilityRole="header" style={styles.section}>
            {resume.title}
          </Text>
          <ResumeField removable resume={me.data.resume} hint={resume.hint} />
        </>
      ) : (
        <LoadProblem error={me.error} loading={me.isLoading} onRetry={me.refetch} />
      )}
      <Text variant="title" accessibilityRole="header" style={styles.section}>
        {profile.account}
      </Text>
      <MenuRow
        icon="bell"
        label={notifications.title}
        count={me.data?.unreadNotifications}
        countLabel={notifications.unread}
        onPress={() => router.push("/notifications")}
      />
      <MenuRow
        icon="chat"
        label={chats.title}
        count={me.data?.unreadChats}
        countLabel={chats.unread}
        onPress={() => router.push("/chats")}
      />
      <MenuRow icon="calendar" label={work.title} onPress={() => router.push("/work")} />
      <MenuRow
        icon="briefcase"
        label={offers.title}
        count={me.data?.unseenOffers}
        countLabel={offers.unseen}
        onPress={() => router.push("/offers")}
      />
      <MenuRow icon="search" label={alerts.title} onPress={() => router.push("/alerts")} />
      <MenuRow icon="star" label={reviews.title} onPress={() => router.push("/reviews")} />
      <MenuRow icon="call" label={whatsapp.title} onPress={() => router.push("/whatsapp")} />
      <MenuRow icon="phone" label={profile.devices} onPress={() => router.push("/devices")} />
      <LanguageRow />
      <MenuRow icon="logOut" label={profile.logOut} onPress={() => setConfirming(true)} />
      <MenuRow icon="trash" label={deleteAccount.title} onPress={() => router.push("/delete-account")} />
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
  employers: { textAlign: "center", marginTop: spacing.md },
  person: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginTop: spacing.lg },
  names: { flex: 1, gap: 2 },
  edit: { marginTop: spacing.md },
  section: { marginTop: spacing.xxl, marginBottom: spacing.xs },
});
