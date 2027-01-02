import type { CompanyDetail } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ActivityIndicator, Linking, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/errors";
import { useIsOnline } from "@/api/query-client";
import { useSideTexts } from "@/auth/side-texts";
import { CompanyLogo } from "@/companies/company-logo";
import { useCompany } from "@/companies/queries";
import { Button } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { FormSection } from "@/components/form-section";
import { JobRow } from "@/components/job-row";
import { JobRowPlaceholders } from "@/components/placeholders";
import { LoadProblem } from "@/components/problem";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { fill, useStrings } from "@/i18n";
import { formatDate } from "@/jobs/format-job";
import { useJobs } from "@/jobs/queries";
import { socialNames } from "@/me/social-links";
import { ReportButton } from "@/reports/report-button";
import { Stars } from "@/reviews/stars";
import { useTheme } from "@/theme/theme";

/** An employer: a company or a private person, with their jobs and reviews */
export default function CompanyScreen() {
  const { id } = useLocalSearchParams<"/company/[id]">();
  const strings = useStrings();
  const { browse } = useSideTexts();
  const router = useRouter();
  const online = useIsOnline();
  const { data, error, isLoading, refetch } = useCompany(id);
  return (
    <Screen back>
      {data ? (
        <Company company={data} />
      ) : error instanceof ApiError && error.code === "NOT_FOUND" ? (
        <EmptyState
          icon="building"
          title={strings.companies.notFound}
          action={{ label: browse, onPress: () => router.replace("/") }}
        />
      ) : (
        <LoadProblem error={error} loading={online && isLoading} onRetry={refetch} />
      )}
    </Screen>
  );
}

function Company({ company }: { company: CompanyDetail }) {
  const strings = useStrings();
  const { companies: texts, reviews: reviewTexts } = strings;
  const { colors } = useTheme();
  const { name, logo, isPrivatePerson, description, rating, phone, address, position, socialLinks, reviews } = company;
  const average = rating.average?.toFixed(1).replace(".", strings.format.decimalSeparator);

  return (
    <>
      <View style={styles.head}>
        <CompanyLogo name={name} logo={logo} size={64} />
        <View style={styles.names}>
          <Text variant="heading" accessibilityRole="header">
            {name}
          </Text>
          {isPrivatePerson && (
            <Text variant="small" color="textSecondary">
              {strings.job.privatePerson}
            </Text>
          )}
          {average && (
            <Text variant="small" color="textSecondary">
              {`★ ${average} / 5 · ${fill(reviewTexts.count, { count: rating.count })}`}
            </Text>
          )}
        </View>
      </View>
      {description && (
        <FormSection title={texts.about}>
          <Text>{description}</Text>
        </FormSection>
      )}
      <FormSection title={texts.openJobs}>
        <CompanyJobs companyId={company.id} />
      </FormSection>
      {address && (
        <FormSection title={texts.address}>
          <Text selectable>{address}</Text>
          {position && !position.approximate && (
            <View style={styles.start}>
              <Button
                variant="link"
                label={strings.job.directions}
                onPress={() =>
                  Linking.openURL(
                    `https://www.google.com/maps/dir/?api=1&destination=${position.latitude},${position.longitude}`,
                  )
                }
              />
            </View>
          )}
        </FormSection>
      )}
      {(phone || socialLinks.length > 0) && (
        <FormSection title={texts.contact}>
          <View style={styles.contacts}>
            {phone && (
              <Button variant="quiet" label={fill(strings.job.call, { phone })} onPress={() => Linking.openURL(`tel:${phone}`)} />
            )}
            {socialLinks.map(({ kind, url, label }) => (
              <View key={kind} style={styles.start}>
                <Button
                  variant="link"
                  label={fill(texts.openLink, { kind: socialNames[kind], label })}
                  onPress={() => Linking.openURL(url)}
                />
              </View>
            ))}
          </View>
        </FormSection>
      )}
      {reviews.length > 0 && (
        <FormSection title={strings.reviews.title}>
          {reviews.map(({ id, author, jobTitle, createdAt, rating: stars, comment }) => (
            <View key={id} style={[styles.review, { borderBottomColor: colors.borderSubtle }]}>
              <Text variant="bodyStrong">{author.company?.name ?? author.name}</Text>
              <Text variant="small" color="textSecondary">
                {`${jobTitle} · ${formatDate(createdAt, strings).short}`}
              </Text>
              <Stars rating={stars} />
              <Text>{comment}</Text>
            </View>
          ))}
        </FormSection>
      )}
      <View style={styles.report}>
        <ReportButton targetType="USER" targetId={company.ownerId} subject={name} />
      </View>
    </>
  );
}

function CompanyJobs({ companyId }: { companyId: string }) {
  const strings = useStrings();
  const router = useRouter();
  const { colors } = useTheme();
  const online = useIsOnline();
  const list = useJobs({ companyId });
  const { jobs, complete } = list.data ?? {};
  // While another employer's jobs are still shown in their place
  if (!jobs || list.isPlaceholderData) {
    return online && !list.error ? (
      <JobRowPlaceholders count={2} />
    ) : (
      <LoadProblem error={list.error} onRetry={list.refetch} />
    );
  }
  if (jobs.length === 0) return <Text color="textSecondary">{strings.companies.noJobs}</Text>;
  return (
    <>
      {jobs.map((job) => (
        <JobRow key={job.id} job={job} onPress={() => router.push({ pathname: "/job/[id]", params: { id: job.id } })} />
      ))}
      {!complete &&
        (list.isFetchingNextPage ? (
          <ActivityIndicator accessibilityLabel={strings.search.loadingMore} color={colors.actionPrimary} style={styles.more} />
        ) : (
          <View style={styles.more}>
            <Button variant="quiet" label={strings.discover.seeAll} onPress={() => list.fetchNextPage()} />
          </View>
        ))}
    </>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginTop: spacing.sm },
  names: { flex: 1, gap: 2 },
  start: { alignItems: "flex-start" },
  contacts: { gap: spacing.xs, marginTop: spacing.xs },
  review: { gap: spacing.xs, paddingVertical: spacing.md, borderBottomWidth: 1 },
  report: { alignItems: "flex-start", marginTop: spacing.lg },
  more: { marginTop: spacing.md },
});
