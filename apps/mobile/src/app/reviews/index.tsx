import type { MyReviews } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { useIsOnline } from "@/api/query-client";
import { useSession } from "@/auth/session";
import { Button } from "@/components/button";
import { FormSection } from "@/components/form-section";
import { LoginPrompt } from "@/components/login-prompt";
import { LoadProblem, OfflineNotice } from "@/components/problem";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { fill, useStrings } from "@/i18n";
import { formatDate } from "@/jobs/format-job";
import { Avatar } from "@/me/avatar";
import { ReportButton } from "@/reports/report-button";
import { useMyReviews } from "@/reviews/queries";
import { Stars } from "@/reviews/stars";
import { useTheme } from "@/theme/theme";

export default function ReviewsScreen() {
  const { reviews: texts } = useStrings();
  const online = useIsOnline();
  const isUser = useSession().status === "user";
  const { data, error, isLoading, refetch } = useMyReviews();
  return (
    <Screen back title={texts.title}>
      {!isUser ? (
        <LoginPrompt icon="star" text={texts.guestText} />
      ) : data ? (
        <Reviews reviews={data} />
      ) : (
        <LoadProblem error={error} loading={online && isLoading} onRetry={refetch} />
      )}
    </Screen>
  );
}

function Reviews({ reviews: { rating, pending, received, written } }: { reviews: MyReviews }) {
  const strings = useStrings();
  const { reviews: texts, format } = strings;
  const router = useRouter();
  const average = rating.average?.toFixed(1).replace(".", format.decimalSeparator);
  return (
    <>
      <OfflineNotice />
      <Text color="textSecondary" style={styles.intro}>
        {texts.intro}
      </Text>
      <FormSection title={texts.pending}>
        {pending.length === 0 && <Text color="textSecondary">{texts.pendingEmpty}</Text>}
        {pending.map(({ job, subject }) => (
          <Entry key={`${job.id} ${subject.id}`} person={subject} details={job.title}>
            <Button
              variant="strong"
              label={texts.write}
              accessibilityLabel={`${texts.write}: ${nameOf(subject)}, ${job.title}`}
              onPress={() =>
                router.push({ pathname: "/reviews/write", params: { jobId: job.id, subjectId: subject.id } })
              }
            />
          </Entry>
        ))}
      </FormSection>
      <FormSection title={texts.received}>
        {received.length === 0 ? (
          <Text color="textSecondary">{texts.receivedEmpty}</Text>
        ) : (
          <Text weight="600">
            {[average && `${average} / 5`, fill(texts.count, { count: rating.count })].filter(Boolean).join(" · ")}
          </Text>
        )}
        {received.map(({ id, author, jobTitle, createdAt, rating: stars, comment }) => (
          <Entry key={id} person={author} details={`${jobTitle} · ${formatDate(createdAt, strings).short}`}>
            <Stars rating={stars} />
            <Text>{comment}</Text>
            <View style={styles.report}>
              <ReportButton targetType="REVIEW" targetId={id} subject={`${nameOf(author)}, ${jobTitle}`} />
            </View>
          </Entry>
        ))}
      </FormSection>
      <FormSection title={texts.written}>
        {written.length === 0 && <Text color="textSecondary">{texts.writtenEmpty}</Text>}
        {written.map(({ id, subject, jobTitle, createdAt, rating: stars, comment }) => (
          <Entry key={id} person={subject} details={`${jobTitle} · ${formatDate(createdAt, strings).short}`}>
            <Stars rating={stars} />
            <Text>{comment}</Text>
          </Entry>
        ))}
      </FormSection>
    </>
  );
}

type Person = MyReviews["pending"][number]["subject"];
const nameOf = ({ company, name }: Person) => company?.name ?? name;

function Entry({ person, details, children }: { person: Person; details: string; children: ReactNode }) {
  const { companies, hiring } = useStrings();
  const router = useRouter();
  const { colors } = useTheme();
  const name = nameOf(person);
  const { company, role } = person;
  const page = company
    ? { label: fill(companies.openPage, { name }), open: () => router.push({ pathname: "/company/[id]", params: { id: company.id } }) }
    : role === "SEEKER"
      ? { label: `${hiring.viewProfile}: ${name}`, open: () => router.push({ pathname: "/worker/[id]", params: { id: person.id } }) }
      : null;
  return (
    <View style={[styles.entry, { borderBottomColor: colors.borderSubtle }]}>
      <Pressable
        disabled={!page}
        accessibilityRole={page ? "button" : undefined}
        accessibilityLabel={page ? `${page.label}. ${details}` : undefined}
        onPress={page?.open}
        style={({ pressed }) => [styles.person, pressed && styles.pressed]}
      >
        <Avatar name={name} image={person.avatar} size={44} />
        <View style={styles.names}>
          <Text variant="bodyStrong">{name}</Text>
          <Text variant="small" color="textSecondary">
            {details}
          </Text>
        </View>
      </Pressable>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { marginTop: spacing.xs },
  entry: { gap: spacing.xs, paddingVertical: spacing.md, borderBottomWidth: 1 },
  person: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  pressed: { opacity: 0.6 },
  names: { flex: 1, gap: 2 },
  report: { alignItems: "flex-start", marginVertical: -spacing.xs },
});
