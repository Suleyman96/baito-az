import { radius, spacing } from "@baito/tokens";
import { StyleSheet, View } from "react-native";

import type { OwnApplication } from "@/api/responses";
import { Button } from "@/components/button";
import { Icon } from "@/components/icon";
import { Tag } from "@/components/tag";
import { Text } from "@/components/text";
import { fill, useStrings } from "@/i18n";
import { formatDate } from "@/jobs/format-job";
import { useTheme } from "@/theme/theme";

import { StatusTag } from "./status-tag";

type ApplicationCardProps = { application: OwnApplication; onOpenJob: () => void };

export function ApplicationCard({ application, onOpenJob }: ApplicationCardProps) {
  const strings = useStrings();
  const { applications: texts } = strings;
  const { colors } = useTheme();
  const { job, status, message, resume, address, createdAt } = application;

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
      {address && (
        <View style={[styles.address, { backgroundColor: colors.surfaceSubtle }]}>
          <Icon name="pin" size={20} color={colors.textPlace} strokeWidth={2} />
          <View style={styles.addressText}>
            <Text weight="600" selectable>
              {address}
            </Text>
            <Text variant="small" color="textSecondary">
              {strings.job.addressForYou}
            </Text>
          </View>
        </View>
      )}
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
      {/* What can be done with this application. Withdrawing it will be a second button here */}
      {job.open && (
        <View style={styles.actions}>
          <Button variant="link" label={texts.openJob} accessibilityLabel={`${texts.openJob}: ${job.title}`} onPress={onOpenJob} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.xs, paddingVertical: spacing.md, borderBottomWidth: 1 },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  address: { flexDirection: "row", gap: spacing.xs, padding: spacing.sm, borderRadius: radius.control },
  addressText: { flex: 1, gap: 2 },
  file: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  fileName: { flexShrink: 1 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.lg },
});
