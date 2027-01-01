import { spacing } from "@baito/tokens";
import { StyleSheet, View } from "react-native";

import type { OwnApplication } from "@/api/responses";
import { Button } from "@/components/button";
import { Icon } from "@/components/icon";
import { Tag } from "@/components/tag";
import { Text } from "@/components/text";
import { fill, useStrings } from "@/i18n";
import { formatDate } from "@/jobs/format-job";
import { useTheme } from "@/theme/theme";

import { AcceptedWork } from "./accepted-work";
import { canWithdraw } from "./status";
import { StatusTag } from "./status-tag";
import { WithdrawButton } from "./withdraw-button";

type ApplicationCardProps = { application: OwnApplication; onOpenJob: () => void };

export function ApplicationCard({ application, onOpenJob }: ApplicationCardProps) {
  const strings = useStrings();
  const { applications: texts } = strings;
  const { colors } = useTheme();
  const { job, status, message, resume, address, work, createdAt, updatedAt } = application;
  const withdrawable = canWithdraw(status, job.status);

  return (
    <View style={[styles.card, { borderBottomColor: colors.borderSubtle }]}>
      <View style={styles.tags}>
        <StatusTag status={status} />
        {!job.open && <Tag label={job.status === "COMPLETED" ? texts.jobCompleted : strings.job.closed} />}
      </View>
      <Text variant="bodyStrong" accessibilityRole="header">
        {job.title}
      </Text>
      <Text variant="small" color="textSecondary">
        {`${job.company.name} · ${fill(texts.sentOn, { date: formatDate(createdAt, strings).short })}`}
      </Text>
      {status === "WITHDRAWN" && (
        <Text variant="small">
          {[fill(texts.withdrawnOn, { date: formatDate(updatedAt, strings).short }), job.open && texts.applyAgain]
            .filter(Boolean)
            .join(" ")}
        </Text>
      )}
      {work && <AcceptedWork work={work} address={address} employerName={job.company.name} />}
      {message && (
        <Text variant="small" color="textSecondary" numberOfLines={3}>
          {`“${message}”`}
        </Text>
      )}
      {resume && (
        <View style={styles.file}>
          <Icon name="file" size={18} />
          <Text variant="small" numberOfLines={1} style={styles.fileName}>
            {resume.fileName}
          </Text>
        </View>
      )}
      {(job.open || withdrawable) && (
        <View style={styles.actions}>
          {job.open && (
            <Button variant="link" label={texts.openJob} accessibilityLabel={`${texts.openJob}: ${job.title}`} onPress={onOpenJob} />
          )}
          {withdrawable && <WithdrawButton applicationId={application.id} job={job} />}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.xs, paddingVertical: spacing.md, borderBottomWidth: 1 },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  file: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  fileName: { flexShrink: 1 },
  actions: { flexDirection: "row", flexWrap: "wrap", columnGap: spacing.lg },
});
