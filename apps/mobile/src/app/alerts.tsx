import type { JobAlerts } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { AccessibilityInfo, StyleSheet, View } from "react-native";

import { useAddAlert, useJobAlerts, useRemoveAlert } from "@/alerts/queries";
import { errorText } from "@/api/errors";
import { useIsOnline } from "@/api/query-client";
import { SeekerOnly } from "@/auth/seeker-only";
import { useSession } from "@/auth/session";
import { Button } from "@/components/button";
import { FormFooter } from "@/components/form-footer";
import { FormSection } from "@/components/form-section";
import { LoginPrompt } from "@/components/login-prompt";
import { OptionList } from "@/components/option-list";
import { LoadProblem, OfflineNotice } from "@/components/problem";
import { Screen } from "@/components/screen";
import { SelectField } from "@/components/select-field";
import { Text } from "@/components/text";
import { fill, useStrings } from "@/i18n";
import { categoryLook, categorySlugs } from "@/jobs/categories";
import { useConfig, useDistrictName } from "@/jobs/queries";
import { useTheme } from "@/theme/theme";

/** New jobs the user wants to hear about. The search opens it with the district and category that were chosen there */
export default function AlertsScreen() {
  return (
    <SeekerOnly>
      <AlertsContent />
    </SeekerOnly>
  );
}

function AlertsContent() {
  const { alerts: texts } = useStrings();
  const online = useIsOnline();
  const isUser = useSession().status === "user";
  const { data, error, isLoading, refetch } = useJobAlerts();
  return (
    <Screen back title={texts.title}>
      {!isUser ? (
        <LoginPrompt icon="bell" text={texts.guestText} />
      ) : data ? (
        <Alerts alerts={data} />
      ) : (
        <LoadProblem error={error} loading={online && isLoading} onRetry={refetch} />
      )}
    </Screen>
  );
}

function Alerts({ alerts: { items, max } }: { alerts: JobAlerts }) {
  const strings = useStrings();
  const { alerts: texts } = strings;
  const { colors } = useTheme();
  const nameOf = useAlertName();
  const remove = useRemoveAlert();
  return (
    <>
      <OfflineNotice />
      <Text color="textSecondary" style={styles.intro}>
        {texts.subtitle}
      </Text>
      <FormSection title={texts.adding}>
        {items.length < max ? <AddAlert /> : <Text color="textSecondary">{fill(texts.limit, { count: max })}</Text>}
      </FormSection>
      <FormSection title={texts.yours}>
        {items.length === 0 && <Text color="textSecondary">{texts.none}</Text>}
        {items.map((alert) => (
          <View key={alert.id} style={[styles.alert, { borderBottomColor: colors.borderSubtle }]}>
            <Text weight="600" style={styles.name}>
              {nameOf(alert)}
            </Text>
            <Button
              variant="link"
              label={texts.remove}
              accessibilityLabel={`${texts.remove}: ${nameOf(alert)}`}
              busy={remove.isPending && remove.variables === alert.id}
              onPress={() => remove.mutate(alert.id)}
            />
          </View>
        ))}
        {remove.error && (
          <Text color="textError" accessibilityRole="alert">
            {errorText(remove.error, strings)}
          </Text>
        )}
      </FormSection>
    </>
  );
}

type Choice = { district: string | null; category: string | null };

function useAlertName() {
  const { alerts, filters, category: names } = useStrings();
  const districtName = useDistrictName();
  const districtOf = (slug: string | null) => (slug ? districtName(slug) : filters.allDistricts);
  const categoryOf = (slug: string | null) => (slug ? names[categoryLook(slug)] : alerts.anyCategory);
  return ({ district, category }: Choice) => `${districtOf(district)} · ${categoryOf(category)}`;
}

function AddAlert() {
  const strings = useStrings();
  const { alerts: texts, filters } = strings;
  const params = useLocalSearchParams<{ district?: string; category?: string }>();
  const config = useConfig();
  const districtName = useDistrictName();
  const [choice, setChoice] = useState<Choice>({ district: params.district || null, category: params.category || null });
  const add = useAddAlert();

  const change = (changed: Partial<Choice>) => {
    setChoice((current) => ({ ...current, ...changed }));
    add.reset();
  };
  const districts = [
    { value: null, label: filters.allDistricts },
    ...(config.data?.districts ?? []).map(({ slug }) => ({ value: slug, label: districtName(slug) })),
  ];
  const categories = [
    { value: null, label: texts.anyCategory },
    ...categorySlugs.map((slug) => ({ value: slug as string, label: strings.category[categoryLook(slug)] })),
  ];

  return (
    <>
      <SelectField label={filters.district} value={districts.find(({ value }) => value === choice.district)?.label ?? ""}>
        {(close) => (
          <OptionList
            options={districts}
            isSelected={(district) => choice.district === district}
            onPress={({ value }) => {
              change({ district: value });
              close();
            }}
            searchLabel={filters.districtSearch}
          />
        )}
      </SelectField>
      <SelectField label={filters.category} value={categories.find(({ value }) => value === choice.category)?.label ?? ""}>
        {(close) => (
          <OptionList
            options={categories}
            isSelected={(category) => choice.category === category}
            onPress={({ value }) => {
              change({ category: value });
              close();
            }}
            searchLabel={filters.category}
          />
        )}
      </SelectField>
      {add.isSuccess && (
        <Text color="statusAcceptedText" accessibilityLiveRegion="polite" style={styles.added}>
          {texts.added}
        </Text>
      )}
      <FormFooter
        error={add.error && errorText(add.error, strings)}
        submitLabel={texts.add}
        busy={add.isPending}
        onSubmit={() =>
          add.mutate(choice, { onSuccess: () => AccessibilityInfo.announceForAccessibility(texts.added) })
        }
      />
    </>
  );
}

const styles = StyleSheet.create({
  intro: { marginTop: spacing.xs },
  alert: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 56, borderBottomWidth: 1 },
  name: { flex: 1 },
  added: { marginTop: spacing.md },
});
