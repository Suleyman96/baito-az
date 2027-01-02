import { radius, spacing } from "@baito/tokens";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";

import type { Account } from "@/auth/session";
import { Button } from "@/components/button";
import { MenuRow } from "@/components/menu-row";
import { LoadProblem } from "@/components/problem";
import { Text } from "@/components/text";
import { useStrings } from "@/i18n";
import { AccountHead, AccountMenu } from "@/me/account-parts";
import { useMe } from "@/me/queries";
import { useTheme } from "@/theme/theme";

/** The employer's own account */
export function EmployerProfile({ account }: { account: Account }) {
  const { company: texts, offers, saved, workers } = useStrings();
  const router = useRouter();
  const me = useMe();

  return (
    <>
      <AccountHead account={account} me={me.data} />
      <Text variant="title" accessibilityRole="header" style={styles.section}>
        {texts.section}
      </Text>
      {me.data ? (
        <CompanyCard company={me.data.company} />
      ) : (
        <LoadProblem error={me.error} loading={me.isLoading} onRetry={me.refetch} />
      )}
      <AccountMenu me={me.data}>
        <MenuRow
          icon="briefcase"
          label={workers.sentTitle}
          count={me.data?.unseenOffers}
          countLabel={offers.unseen}
          onPress={() => router.push("/sent-offers")}
        />
        <MenuRow icon="heart" label={saved.title} onPress={() => router.push("/saved")} />
      </AccountMenu>
    </>
  );
}

function CompanyCard({ company }: { company: NonNullable<ReturnType<typeof useMe>["data"]>["company"] }) {
  const { company: texts, job } = useStrings();
  const router = useRouter();
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.surfaceSubtle }]}>
      {company && (
        <View>
          <Text variant="bodyStrong">{company.name}</Text>
          {company.isPrivatePerson && (
            <Text variant="small" color="textSecondary">
              {job.privatePerson}
            </Text>
          )}
        </View>
      )}
      <Button variant="strong" label={texts.edit} onPress={() => router.push("/company-details")} />
      {company && (
        <Button
          variant="link"
          label={texts.openPage}
          onPress={() => router.push({ pathname: "/company/[id]", params: { id: company.id } })}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: spacing.xxl, marginBottom: spacing.xs },
  card: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.tile },
});
