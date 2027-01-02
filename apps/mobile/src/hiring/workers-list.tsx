import type { HiresPage } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useRouter } from "expo-router";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { MessageButton } from "@/chats/message-button";
import { Button } from "@/components/button";
import { Chip } from "@/components/chip";
import { ContactButton } from "@/components/contact-button";
import { EmptyState } from "@/components/empty-state";
import { FormSection } from "@/components/form-section";
import { PagedScreen } from "@/components/paged-screen";
import { Pay } from "@/components/pay";
import { Tag } from "@/components/tag";
import { Text } from "@/components/text";
import { fill, useStrings } from "@/i18n";
import { formatDate } from "@/jobs/format-job";
import { Avatar } from "@/me/avatar";
import { useTheme } from "@/theme/theme";
import type { WorkView } from "@/work/queries";
import { WorkFacts } from "@/work/work-facts";

import { CompleteJobButton } from "./complete-job-button";
import { useHires } from "./queries";
import { useRefetchOnFocus } from "./use-refetch-on-focus";

type HiredJob = HiresPage["items"][number];
type Hire = HiredJob["hires"][number];

/** Whom the employer hired, by job */
export function WorkersList({ nav, onSeeApplications }: { nav: ReactNode; onSeeApplications: () => void }) {
  const { hiring: texts } = useStrings();
  const [view, setView] = useState<WorkView>("current");
  const lists = { current: useHires("current"), past: useHires("past") };
  const list = lists[view];
  useRefetchOnFocus(list.refetch);
  const counts = list.data ?? lists.current.data;
  const agreements = view === "current" ? (list.data?.agreements ?? []) : [];

  return (
    <PagedScreen
      title={texts.title}
      list={{ ...list, data: list.data?.items }}
      keyOf={({ key }) => key}
      renderItem={(item) => <JobWithWorkers item={item} />}
      header={
        <>
          {nav}
          <Text color="textSecondary" style={styles.intro}>
            {texts.workersText}
          </Text>
          <View style={styles.views}>
            <Chip
              label={fill(texts.current, { count: counts?.currentCount ?? 0 })}
              selected={view === "current"}
              onPress={() => setView("current")}
            />
            <Chip
              label={fill(texts.past, { count: counts?.pastCount ?? 0 })}
              selected={view === "past"}
              onPress={() => setView("past")}
            />
          </View>
          {agreements.length > 0 && <Agreements agreements={agreements} />}
        </>
      }
      empty={
        view === "past" ? (
          <EmptyState icon="people" title={texts.emptyPast} />
        ) : agreements.length > 0 ? (
          <></>
        ) : (
          <EmptyState
            icon="people"
            title={texts.emptyCurrent}
            text={texts.emptyCurrentText}
            action={{ label: texts.seeApplications, onPress: onSeeApplications }}
          />
        )
      }
    />
  );
}

function JobWithWorkers({ item }: { item: HiredJob }) {
  const strings = useStrings();
  const { hiring: texts, applications } = strings;
  const router = useRouter();
  const { colors } = useTheme();
  const { job, pay, completed, ended, canComplete, completeReminder, unanswered, hires } = item;
  return (
    <View style={[styles.card, { borderBottomColor: colors.borderSubtle }]}>
      <View style={styles.tags}>
        <Tag label={strings.employmentType[job.employmentType]} />
        {completed ? <Tag label={applications.jobCompleted} /> : ended && <Tag label={texts.ended} />}
      </View>
      <Text variant="title" accessibilityRole="header">
        {job.title}
      </Text>
      <Text variant="small" color="textSecondary">
        {fill(texts.workerCount, { count: hires.length })}
      </Text>
      <Pay job={{ pay, employmentType: job.employmentType }} />
      <WorkFacts work={{ ...item, contact: null }} address={null} />
      {job.open && (
        <View style={styles.links}>
          <Button
            variant="link"
            label={applications.openJob}
            accessibilityLabel={`${applications.openJob}: ${job.title}`}
            onPress={() => router.push({ pathname: "/my-job/[id]", params: { id: job.id } })}
          />
        </View>
      )}
      {hires.map((hire) => (
        <Worker key={`${hire.source} ${hire.id}`} hire={hire} job={job} />
      ))}
      {canComplete && (
        <View style={styles.complete}>
          {completeReminder && <Text variant="small">{texts.completeReminder}</Text>}
          <CompleteJobButton jobId={job.id} title={job.title} unanswered={unanswered} />
        </View>
      )}
    </View>
  );
}

function Worker({ hire, job }: { hire: Hire; job: HiredJob["job"] }) {
  const strings = useStrings();
  const { hiring: texts, reviews } = strings;
  const router = useRouter();
  const { id, source, hiredAt, worker, phone, canReview, reviewsFrom } = hire;
  const subject = `${worker.name}, ${job.title}`;
  const openSource = source === "application" ? texts.openApplication : texts.openOffer;
  return (
    <View style={styles.worker}>
      <Person id={worker.hasPage ? worker.id : null} name={worker.name} avatar={worker.avatar}>
        {fill(texts.hiredOn, { date: formatDate(hiredAt, strings).short })}
      </Person>
      {phone && <ContactButton contact={{ method: "PHONE", phone }} />}
      {canReview && (
        <Button
          variant="strong"
          label={reviews.write}
          accessibilityLabel={`${reviews.write}: ${subject}`}
          onPress={() => router.push({ pathname: "/reviews/write", params: { jobId: job.id, subjectId: worker.id } })}
        />
      )}
      {reviewsFrom && (
        <Text variant="small" color="textSecondary">
          {fill(texts.reviewsFrom, { date: formatDate(reviewsFrom, strings).short })}
        </Text>
      )}
      <View style={styles.links}>
        {worker.hasPage && <MessageButton variant="link" userId={worker.id} name={subject} />}
        <Button
          variant="link"
          label={openSource}
          accessibilityLabel={`${openSource}: ${subject}`}
          onPress={() =>
            source === "application"
              ? router.push({ pathname: "/received/[id]", params: { id } })
              : router.push("/sent-offers")
          }
        />
      </View>
    </View>
  );
}

/** Accepted offers about no job in particular */
function Agreements({ agreements }: { agreements: HiresPage["agreements"] }) {
  const strings = useStrings();
  const { hiring: texts } = strings;
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <FormSection title={texts.agreements}>
      <Text variant="small" color="textSecondary">
        {texts.agreementsNote}
      </Text>
      {agreements.map(({ id, name, avatar, agreedAt, personId }) => (
        <View key={id} style={[styles.card, { borderBottomColor: colors.borderSubtle }]}>
          <Person id={personId} name={name} avatar={avatar}>
            {fill(texts.agreedOn, { date: formatDate(agreedAt, strings).short })}
          </Person>
          <View style={styles.links}>
            {personId && <MessageButton variant="link" userId={personId} name={name} />}
            <Button
              variant="link"
              label={texts.openOffer}
              accessibilityLabel={`${texts.openOffer}: ${name}`}
              onPress={() => router.push("/sent-offers")}
            />
          </View>
        </View>
      ))}
    </FormSection>
  );
}

/** id: null for someone whose profile nobody can open any more */
function Person({
  id,
  name,
  avatar,
  children,
}: {
  id: string | null;
  name: string;
  avatar: Hire["worker"]["avatar"];
  children: string;
}) {
  const { hiring: texts } = useStrings();
  const router = useRouter();
  return (
    <Pressable
      disabled={!id}
      accessibilityRole={id ? "button" : undefined}
      accessibilityLabel={id ? `${texts.viewProfile}: ${name}. ${children}` : undefined}
      onPress={() => id && router.push({ pathname: "/worker/[id]", params: { id } })}
      style={({ pressed }) => [styles.person, pressed && styles.pressed]}
    >
      <Avatar name={name} image={avatar} size={44} />
      <View style={styles.names}>
        <Text variant="bodyStrong" color={id ? "textLink" : "textPrimary"}>
          {name}
        </Text>
        <Text variant="small" color="textSecondary">
          {children}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  intro: { marginTop: spacing.md },
  views: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, marginTop: spacing.md },
  card: { gap: spacing.xs, paddingVertical: spacing.md, borderBottomWidth: 1 },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  worker: { gap: spacing.xs, marginTop: spacing.sm },
  person: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  names: { flex: 1, gap: 2 },
  links: { flexDirection: "row", flexWrap: "wrap", columnGap: spacing.lg },
  complete: { gap: spacing.sm, marginTop: spacing.sm },
  pressed: { opacity: 0.6 },
});
