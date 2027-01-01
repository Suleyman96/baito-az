import type { CompanyCard } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";

import { CompanyLogo } from "@/companies/company-logo";
import { useCompanies } from "@/companies/queries";
import { EmptyState } from "@/components/empty-state";
import { Icon } from "@/components/icon";
import { PagedScreen } from "@/components/paged-screen";
import { Text } from "@/components/text";
import { fill, useStrings } from "@/i18n";
import { useDistrictName } from "@/jobs/queries";
import { useTheme } from "@/theme/theme";

export default function CompaniesScreen() {
  const { companies: texts } = useStrings();
  return (
    <PagedScreen
      back
      title={texts.title}
      header={
        <Text color="textSecondary" style={styles.intro}>
          {texts.subtitle}
        </Text>
      }
      list={useCompanies()}
      keyOf={({ id }) => id}
      renderItem={(company) => <CompanyRow company={company} />}
      empty={<EmptyState icon="building" title={texts.empty} />}
    />
  );
}

function CompanyRow({ company: { id, name, logo, jobCount, districts } }: { company: CompanyCard }) {
  const { companies: texts } = useStrings();
  const router = useRouter();
  const { colors } = useTheme();
  const districtName = useDistrictName();
  const details = [fill(texts.jobCount, { count: jobCount }), ...districts.map(districtName)].join(" · ");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}. ${details}`}
      onPress={() => router.push({ pathname: "/company/[id]", params: { id } })}
      style={({ pressed }) => [styles.row, { borderBottomColor: colors.borderSubtle }, pressed && styles.pressed]}
    >
      <CompanyLogo name={name} logo={logo} size={48} />
      <View style={styles.texts}>
        <Text variant="bodyStrong">{name}</Text>
        <Text variant="small" color="textSecondary">
          {details}
        </Text>
      </View>
      <Icon name="chevron" size={20} color={colors.textPlaceholder} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  intro: { marginTop: spacing.xs, marginBottom: spacing.sm },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.sm, borderBottomWidth: 1 },
  texts: { flex: 1, gap: 2 },
  pressed: { opacity: 0.6 },
});
