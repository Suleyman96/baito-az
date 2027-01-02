import { spacing } from "@baito/tokens";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";

import { useSession, type Account } from "@/auth/session";
import { useSideTexts } from "@/auth/side-texts";
import { LanguageRow } from "@/components/language-row";
import { LoginPrompt } from "@/components/login-prompt";
import { MenuRow } from "@/components/menu-row";
import { LoadProblem } from "@/components/problem";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { EmployerProfile } from "@/company/employer-profile";
import { useStrings } from "@/i18n";
import { AccountHead, AccountMenu } from "@/me/account-parts";
import { useMe } from "@/me/queries";
import { ResumeField } from "@/me/resume-field";
import { WorkProfileCard } from "@/me/work-profile-card";

export default function ProfileScreen() {
  const { profile } = useStrings();
  const texts = useSideTexts();
  const session = useSession();
  return (
    <Screen title={profile.title}>
      {session.status === "user" ? (
        session.account.role === "EMPLOYER" ? <EmployerProfile account={session.account} /> : <AccountDetails account={session.account} />
      ) : (
        <>
          <LoginPrompt icon="person" title={profile.guestTitle} text={texts.guestText} />
          <View style={styles.section}>
            <LanguageRow />
          </View>
        </>
      )}
    </Screen>
  );
}

function AccountDetails({ account }: { account: Account }) {
  const { profile, resume, offers, work, alerts } = useStrings();
  const router = useRouter();
  const me = useMe();

  return (
    <>
      <AccountHead account={account} me={me.data} />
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
      <AccountMenu me={me.data}>
        <MenuRow icon="calendar" label={work.title} onPress={() => router.push("/work")} />
        <MenuRow
          icon="briefcase"
          label={offers.title}
          count={me.data?.unseenOffers}
          countLabel={offers.unseen}
          onPress={() => router.push("/offers")}
        />
        <MenuRow icon="search" label={alerts.title} onPress={() => router.push("/alerts")} />
      </AccountMenu>
    </>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: spacing.xxl, marginBottom: spacing.xs },
});
