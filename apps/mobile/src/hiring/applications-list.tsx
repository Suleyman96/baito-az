import { spacing } from "@baito/tokens";
import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import type { ReceivedApplication } from "@/api/responses";
import { Button } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { PagedScreen } from "@/components/paged-screen";
import { Tag } from "@/components/tag";
import { Text } from "@/components/text";
import { fill, useStrings } from "@/i18n";
import { formatDate } from "@/jobs/format-job";
import { Avatar } from "@/me/avatar";
import { useTheme } from "@/theme/theme";

import { useReceivedApplications } from "./queries";
import { ReceivedStatusTag } from "./status-tag";
import { useRefetchOnFocus } from "./use-refetch-on-focus";

type ApplicationsListProps = {
  /** The parts of the tab */
  nav: ReactNode;
  /** Only the applications for this job */
  jobId?: string;
  onShowAll: () => void;
};

export function ApplicationsList({ nav, jobId, onShowAll }: ApplicationsListProps) {
  const { hiring: texts } = useStrings();
  const router = useRouter();
  const list = useReceivedApplications(jobId);
  useRefetchOnFocus(list.refetch);
  const jobTitle = list.data?.[0]?.job.title;

  return (
    <PagedScreen
      title={texts.title}
      list={list}
      header={
        <View style={styles.header}>
          {nav}
          {jobId && (
            <View style={styles.filter}>
              <Text variant="small">{jobTitle ? fill(texts.oneJob, { job: jobTitle }) : texts.oneJobUnnamed}</Text>
              <Button variant="link" label={texts.allJobs} onPress={onShowAll} />
            </View>
          )}
        </View>
      }
      keyOf={({ id }) => id}
      renderItem={(application) => (
        <ApplicationRow
          application={application}
          onPress={() => router.push({ pathname: "/received/[id]", params: { id: application.id } })}
        />
      )}
      empty={<EmptyState icon="people" title={texts.emptyTitle} text={jobId ? texts.emptyJobText : texts.emptyText} />}
    />
  );
}

function ApplicationRow({ application, onPress }: { application: ReceivedApplication; onPress: () => void }) {
  const strings = useStrings();
  const { hiring: texts } = strings;
  const { colors } = useTheme();
  const { applicant, job, status, isNew, hasResume, createdAt } = application;
  const details = [job.title, formatDate(createdAt, strings).short, hasResume && texts.resume]
    .filter(Boolean)
    .join(" · ");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[isNew && texts.new, applicant.name, details].filter(Boolean).join(". ")}
      onPress={onPress}
      style={({ pressed }) => [styles.row, { borderBottomColor: colors.borderSubtle }, pressed && styles.pressed]}
    >
      <Avatar name={applicant.name} image={applicant.avatar} size={48} />
      <View style={styles.texts}>
        <Text variant="bodyStrong">{applicant.name}</Text>
        <Text variant="small" color="textSecondary">
          {details}
        </Text>
        <View style={styles.tags}>
          {isNew && <Tag label={texts.new} background="statusNewBackground" text="statusNewText" />}
          <ReceivedStatusTag status={status} />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { marginBottom: spacing.xs },
  filter: { alignItems: "flex-start", marginTop: spacing.md },
  row: { flexDirection: "row", gap: spacing.sm, paddingVertical: spacing.md, borderBottomWidth: 1 },
  texts: { flex: 1, gap: 2 },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, marginTop: spacing.xs },
  pressed: { opacity: 0.6 },
});
