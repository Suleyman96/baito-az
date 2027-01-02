import { radius, spacing } from "@baito/tokens";
import { useRouter } from "expo-router";
import { Image, StyleSheet, View } from "react-native";

import type { OwnJob } from "@/api/responses";
import { Button } from "@/components/button";
import { Icon } from "@/components/icon";
import { Pay } from "@/components/pay";
import { Tag } from "@/components/tag";
import { Text } from "@/components/text";
import { fill, useStrings, type Strings } from "@/i18n";
import { categoryLook } from "@/jobs/categories";
import { formatDate, formatHours, formatPlace } from "@/jobs/format-job";
import { useDistrictName } from "@/jobs/queries";
import { useTheme } from "@/theme/theme";

import { JobActions } from "./job-actions";
import { jobStatusLook, knownJobStatus } from "./status";

/** What the status means for this job, and what is good to know before an action */
function listNotes(job: OwnJob, strings: Strings): string[] {
  const { ownJobs: texts } = strings;
  const { status, can, rejectReason, lastDay, archivedOn, workStart } = job;
  const oneDay = job.employmentType === "ONE_DAY";
  const date = (day: string) => formatDate(day, strings).short;
  return [
    status === "REJECTED" && texts.rejected,
    status === "REJECTED" && rejectReason && fill(texts.reason, { reason: rejectReason }),
    lastDay && fill(texts.activeUntil, { date: date(lastDay) }),
    archivedOn && fill(texts.archivedOn, { date: date(archivedOn) }),
    can.reactivate && !oneDay && texts.reactivateNote,
    can.reopen && texts.reopenNote,
    status === "CLOSED" && !can.reopen && oneDay && workStart && Date.parse(workStart) <= Date.now() && texts.reopenStarted,
  ].filter((note) => typeof note === "string");
}

export function OwnJobCard({ job }: { job: OwnJob }) {
  const strings = useStrings();
  const { ownJobs: texts } = strings;
  const districtName = useDistrictName();
  const { colors } = useTheme();
  const workTime = job.workStart && `${formatDate(job.workStart, strings).long}, ${formatHours(job)}`;

  return (
    <View style={[styles.card, { borderBottomColor: colors.borderSubtle }]}>
      <View style={styles.top}>
        <JobImage job={job} />
        <View style={styles.summary}>
          <View style={styles.tags}>
            <Tag label={texts.status[knownJobStatus(job.status)]} {...jobStatusLook(job.status)} />
            {job.newDecision && <Tag label={texts.newDecision} background="actionStrong" text="onActionStrong" />}
          </View>
          <Text variant="bodyStrong" accessibilityRole="header">
            {job.title}
          </Text>
          <Text variant="small" color="textSecondary">
            {`${strings.employmentType[job.employmentType]} · ${formatPlace(job, districtName)}`}
          </Text>
          {workTime && <Text variant="small">{workTime}</Text>}
          {job.workersNeeded !== null && (
            <Text variant="small" color="textSecondary">
              {fill(strings.job.people, { count: job.workersNeeded })}
            </Text>
          )}
          <Pay job={job} variant="label" />
          <Text variant="small" color="textSecondary">
            {fill(texts.createdOn, { date: formatDate(job.createdAt, strings).short })}
          </Text>
        </View>
      </View>
      {listNotes(job, strings).map((note) => (
        <Text key={note} variant="small">
          {note}
        </Text>
      ))}
      <Applications job={job} />
      <JobActions job={job} />
    </View>
  );
}

/** The first photo, or the sign of the category */
function JobImage({ job }: { job: OwnJob }) {
  const { category } = useTheme();
  const look = categoryLook(job.category);
  const tint = category(look);
  return (
    <View style={[styles.image, { backgroundColor: tint.background }]}>
      {job.image ? <Image source={{ uri: job.image.url }} accessible={false} style={styles.photo} /> : <Icon category={look} size={26} color={tint.foreground} />}
    </View>
  );
}

function Applications({ job }: { job: OwnJob }) {
  const { ownJobs: texts } = useStrings();
  const router = useRouter();
  const { total, new: unread } = job.applications;
  if (total === 0) {
    return (
      <Text variant="small" color="textSecondary">
        {texts.noApplications}
      </Text>
    );
  }
  const label = [fill(texts.applications, { count: total }), unread > 0 && fill(texts.newApplications, { count: unread })].filter(Boolean).join(" · ");
  return (
    <Button
      variant="quiet"
      label={label}
      accessibilityLabel={`${label}: ${job.title}`}
      onPress={() => router.navigate({ pathname: "/hiring", params: { jobId: job.id } })}
    />
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.xs, paddingVertical: spacing.md, borderBottomWidth: 1 },
  top: { flexDirection: "row", gap: spacing.sm },
  summary: { flex: 1, gap: 2 },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, marginBottom: 2 },
  image: { width: 56, height: 56, borderRadius: radius.control, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  photo: { width: "100%", height: "100%" },
});
