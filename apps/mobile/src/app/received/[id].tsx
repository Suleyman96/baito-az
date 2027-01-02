import { spacing } from "@baito/tokens";
import { useLocalSearchParams, useRouter } from "expo-router";
import type { ReactNode } from "react";
import { Linking, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/errors";
import { useIsOnline } from "@/api/query-client";
import type { ReceivedApplicationDetail } from "@/api/responses";
import { EmployerOnly } from "@/auth/employer-only";
import { MessageButton } from "@/chats/message-button";
import { Button } from "@/components/button";
import { ContactButton } from "@/components/contact-button";
import { EmptyState } from "@/components/empty-state";
import { FormSection } from "@/components/form-section";
import { LoadProblem, OfflineNotice } from "@/components/problem";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { AnswerApplication } from "@/hiring/answer-application";
import { useReceivedApplication } from "@/hiring/queries";
import { ResumeButton } from "@/hiring/resume-button";
import { ReceivedStatusTag } from "@/hiring/status-tag";
import { fill, useStrings } from "@/i18n";
import { formatDate, toAzerbaijan } from "@/jobs/format-job";
import { Avatar } from "@/me/avatar";

/** One application to an own job */
export default function ReceivedApplicationScreen() {
  const { hiring: texts } = useStrings();
  return (
    <EmployerOnly title={texts.applicationTitle} icon="people" guestText={texts.guestText}>
      <ReceivedApplication />
    </EmployerOnly>
  );
}

function ReceivedApplication() {
  const { id } = useLocalSearchParams<"/received/[id]">();
  const { hiring: texts } = useStrings();
  const router = useRouter();
  const online = useIsOnline();
  const { data, error, isLoading, refetch } = useReceivedApplication(id);
  const gone = error instanceof ApiError && error.code === "NOT_FOUND";
  return (
    <Screen back title={texts.applicationTitle}>
      {gone ? (
        <EmptyState
          icon="people"
          title={texts.notFound}
          text={texts.notFoundText}
          action={{ label: texts.seeApplications, onPress: () => router.dismissTo("/hiring") }}
        />
      ) : data ? (
        <Application application={data} />
      ) : (
        <LoadProblem error={error} loading={online && isLoading} onRetry={refetch} />
      )}
    </Screen>
  );
}

function Application({ application }: { application: ReceivedApplicationDetail }) {
  const strings = useStrings();
  const { hiring: texts } = strings;
  const router = useRouter();
  const { applicant, job, status, createdAt, updatedAt, message, resume } = application;
  const withdrawn = status === "WITHDRAWN";
  const day = (moment: string) => formatDate(moment, strings).short;

  return (
    <>
      <OfflineNotice />
      <Applicant applicant={applicant} />
      <View style={styles.facts}>
        <ReceivedStatusTag status={status} />
        <Text variant="small" color="textSecondary">
          {fill(texts.appliedOn, { date: day(createdAt) })}
        </Text>
      </View>
      <Section title={texts.job}>
        <Text weight="600">{job.title}</Text>
        <View style={styles.link}>
          <Button
            variant="link"
            label={strings.applications.openJob}
            accessibilityLabel={`${strings.applications.openJob}: ${job.title}`}
            onPress={() => router.push({ pathname: "/my-job/[id]", params: { id: job.id } })}
          />
        </View>
      </Section>
      {withdrawn ? (
        <Text style={styles.notice}>{fill(texts.withdrawnNotice, { date: day(updatedAt) })}</Text>
      ) : (
        <>
          <Section title={texts.message}>
            <Text color={message ? "textPrimary" : "textSecondary"} selectable={Boolean(message)}>
              {message ?? texts.noMessage}
            </Text>
          </Section>
          <Section title={texts.resume}>
            {resume ? <ResumeButton resume={resume} /> : <Text color="textSecondary">{texts.noResume}</Text>}
          </Section>
        </>
      )}
      {/* Also of a withdrawn one: it explains why an answer came too late */}
      <AnswerApplication application={application} />
      {!withdrawn && <Contacts applicant={applicant} canWrite={status === "ACCEPTED" && applicant.hasPage} />}
    </>
  );
}

type Person = ReceivedApplicationDetail["applicant"];

function Applicant({ applicant: { id, name, avatar, memberSince, rating, hasPage } }: { applicant: Person }) {
  const strings = useStrings();
  const { hiring: texts, reviews, format } = strings;
  const router = useRouter();
  const average = rating.average?.toFixed(1).replace(".", format.decimalSeparator);
  const since = toAzerbaijan(memberSince).getUTCFullYear();
  return (
    <>
      <View style={styles.person}>
        <Avatar name={name} image={avatar} />
        <View style={styles.names}>
          <Text variant="title" accessibilityRole="header">
            {name}
          </Text>
          <Text variant="small">
            {average ? `★ ${average} · ${fill(reviews.count, { count: rating.count })}` : texts.noReviews}
          </Text>
          <Text variant="small" color="textSecondary">
            {fill(texts.memberSince, { date: `${formatDate(memberSince, strings).short} ${since}` })}
          </Text>
        </View>
      </View>
      {hasPage && (
        <View style={styles.profile}>
          <Button
            variant="quiet"
            label={texts.viewProfile}
            accessibilityLabel={`${texts.viewProfile}: ${name}`}
            onPress={() => router.push({ pathname: "/worker/[id]", params: { id } })}
          />
        </View>
      )}
    </>
  );
}

function Contacts({ applicant: { id, name, phone, email }, canWrite }: { applicant: Person; canWrite: boolean }) {
  const { hiring: texts } = useStrings();
  if (!phone && !email && !canWrite) return null;
  return (
    <Section title={texts.contacts}>
      {canWrite && <MessageButton userId={id} name={name} />}
      {phone && <ContactButton contact={{ method: "PHONE", phone }} />}
      {email && (
        <Button
          variant="quiet"
          label={fill(texts.writeEmail, { email })}
          onPress={() => Linking.openURL(`mailto:${email}`)}
        />
      )}
    </Section>
  );
}

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <FormSection title={title}>
    <View style={styles.section}>{children}</View>
  </FormSection>
);

const styles = StyleSheet.create({
  person: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginTop: spacing.lg },
  names: { flex: 1, gap: 2 },
  profile: { marginTop: spacing.md },
  facts: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm, marginTop: spacing.md },
  section: { gap: spacing.sm, marginTop: spacing.xs },
  link: { alignItems: "flex-start", marginVertical: -spacing.xs },
  notice: { marginTop: spacing.xl },
});
