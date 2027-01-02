import type { Agreement } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import type { OwnWork } from "@/api/responses";
import { SeekerOnly } from "@/auth/seeker-only";
import { useSession } from "@/auth/session";
import { MessageButton } from "@/chats/message-button";
import { CompanyLogo } from "@/companies/company-logo";
import { Button } from "@/components/button";
import { Chip } from "@/components/chip";
import { EmptyState } from "@/components/empty-state";
import { FormSection } from "@/components/form-section";
import { LoginPrompt } from "@/components/login-prompt";
import { PagedScreen } from "@/components/paged-screen";
import { Pay } from "@/components/pay";
import { Screen } from "@/components/screen";
import { Tag } from "@/components/tag";
import { Text } from "@/components/text";
import { fill, useStrings } from "@/i18n";
import { formatDate } from "@/jobs/format-job";
import { Avatar } from "@/me/avatar";
import { useTheme } from "@/theme/theme";
import { useWork, type WorkView } from "@/work/queries";
import { WorkFacts } from "@/work/work-facts";

export default function WorkScreen() {
  return (
    <SeekerOnly instead={{ pathname: "/hiring", params: { view: "workers" } }}>
      <WorkContent />
    </SeekerOnly>
  );
}

function WorkContent() {
  const { work } = useStrings();
  return useSession().status === "user" ? (
    <Work />
  ) : (
    <Screen back title={work.title}>
      <LoginPrompt icon="calendar" text={work.guestText} />
    </Screen>
  );
}

function Work() {
  const strings = useStrings();
  const { work: texts } = strings;
  const router = useRouter();
  const [view, setView] = useState<WorkView>("current");
  const lists = { current: useWork("current"), past: useWork("past") };
  const list = lists[view];
  const counts = list.data ?? lists.current.data;
  const agreements = view === "current" ? (list.data?.agreements ?? []) : [];

  return (
    <PagedScreen
      back
      title={texts.title}
      list={{ ...list, data: list.data?.items }}
      keyOf={({ source, id }) => `${source} ${id}`}
      renderItem={(item) => <WorkCard item={item} />}
      header={
        <>
          <Text color="textSecondary" style={styles.intro}>
            {texts.subtitle}
          </Text>
          <View style={styles.views}>
            <Chip label={fill(texts.current, { count: counts?.currentCount ?? 0 })} selected={view === "current"} onPress={() => setView("current")} />
            <Chip label={fill(texts.past, { count: counts?.pastCount ?? 0 })} selected={view === "past"} onPress={() => setView("past")} />
          </View>
          {agreements.length > 0 && <Agreements agreements={agreements} />}
        </>
      }
      empty={
        view === "past" ? (
          <EmptyState icon="calendar" title={texts.emptyPast} />
        ) : agreements.length > 0 ? (
          <></>
        ) : (
          <EmptyState
            icon="calendar"
            title={texts.emptyCurrent}
            text={texts.emptyCurrentText}
            action={{ label: strings.browseJobs, onPress: () => router.navigate("/") }}
          />
        )
      }
    />
  );
}

function WorkCard({ item }: { item: OwnWork }) {
  const strings = useStrings();
  const { work: texts, applications, reviews } = strings;
  const router = useRouter();
  const { colors } = useTheme();
  const { job, company, completed, ended, hiredAt, canReview, reviewsFrom } = item;
  const { ownerId } = company;
  return (
    <View style={[styles.card, { borderBottomColor: colors.borderSubtle }]}>
      <View style={styles.tags}>
        <Tag label={strings.employmentType[job.employmentType]} />
        {completed ? <Tag label={applications.jobCompleted} /> : ended && <Tag label={texts.ended} />}
      </View>
      <View style={styles.person}>
        <CompanyLogo name={company.name} logo={company.logo} size={44} />
        <View style={styles.names}>
          <Text variant="bodyStrong" accessibilityRole="header">
            {job.title}
          </Text>
          <Text variant="small" color="textSecondary">
            {`${company.name} · ${fill(texts.hiredOn, { date: formatDate(hiredAt, strings).short })}`}
          </Text>
        </View>
      </View>
      <Pay job={{ pay: item.pay, employmentType: job.employmentType }} />
      <WorkFacts work={item} address={item.address} />
      {canReview && ownerId && (
        <Button
          variant="strong"
          label={reviews.write}
          accessibilityLabel={`${reviews.write}: ${company.name}, ${job.title}`}
          onPress={() => router.push({ pathname: "/reviews/write", params: { jobId: job.id, subjectId: ownerId } })}
        />
      )}
      {reviewsFrom && (
        <Text variant="small" color="textSecondary">
          {fill(texts.reviewsFrom, { date: formatDate(reviewsFrom, strings).short })}
        </Text>
      )}
      <View style={styles.links}>
        {ownerId && <MessageButton variant="link" userId={ownerId} name={`${company.name}, ${job.title}`} />}
        {job.open && (
          <Button
            variant="link"
            label={applications.openJob}
            accessibilityLabel={`${applications.openJob}: ${job.title}`}
            onPress={() => router.push({ pathname: "/job/[id]", params: { id: job.id } })}
          />
        )}
      </View>
    </View>
  );
}

/** Accepted offers about no job in particular */
function Agreements({ agreements }: { agreements: Agreement[] }) {
  const strings = useStrings();
  const { work: texts } = strings;
  const { colors } = useTheme();
  return (
    <FormSection title={texts.agreements}>
      <Text variant="small" color="textSecondary">
        {texts.agreementsNote}
      </Text>
      {agreements.map(({ id, name, avatar, agreedAt, personId }) => (
        <View key={id} style={[styles.card, { borderBottomColor: colors.borderSubtle }]}>
          <View style={styles.person}>
            <Avatar name={name} image={avatar} size={44} />
            <View style={styles.names}>
              <Text variant="bodyStrong">{name}</Text>
              <Text variant="small" color="textSecondary">
                {fill(texts.agreedOn, { date: formatDate(agreedAt, strings).short })}
              </Text>
            </View>
          </View>
          {personId && (
            <View style={styles.links}>
              <MessageButton variant="link" userId={personId} name={name} />
            </View>
          )}
        </View>
      ))}
    </FormSection>
  );
}

const styles = StyleSheet.create({
  intro: { marginTop: spacing.xs },
  views: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, marginTop: spacing.md },
  card: { gap: spacing.xs, paddingVertical: spacing.md, borderBottomWidth: 1 },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  person: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  names: { flex: 1, gap: 2 },
  links: { flexDirection: "row", flexWrap: "wrap", columnGap: spacing.lg, marginBottom: -spacing.xs },
});
