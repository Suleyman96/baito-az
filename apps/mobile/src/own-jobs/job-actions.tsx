import { spacing } from "@baito/tokens";
import { useRouter } from "expo-router";
import { useState } from "react";
import { AccessibilityInfo, StyleSheet, View } from "react-native";

import { errorText } from "@/api/errors";
import type { OwnJob } from "@/api/responses";
import { Button } from "@/components/button";
import { ConfirmSheet } from "@/components/confirm-sheet";
import { Text } from "@/components/text";
import { fill, useStrings } from "@/i18n";

import { isJobChanged, useChangeJob, type JobChange } from "./queries";
import { ReactivateSheet } from "./reactivate-sheet";

type Action = JobChange["action"];

/** What the server lets the employer do with a job now. Closing, completing and a new date are asked about first */
export function JobActions({ job }: { job: OwnJob }) {
  const strings = useStrings();
  const { ownJobs: texts } = strings;
  const router = useRouter();
  const change = useChangeJob(job.id);
  const [asked, setAsked] = useState<Action | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { can, applications } = job;
  const oneDay = job.employmentType === "ONE_DAY";

  function ask(action: Action) {
    change.reset();
    setNotice(null);
    setAsked(action);
  }

  function say(text: string) {
    setAsked(null);
    setNotice(text);
    AccessibilityInfo.announceForAccessibility(text);
  }

  const showResult = (action: Action) => ({
    onSuccess: () => say(texts.done[action]),
    onError: (error: Error) => {
      if (isJobChanged(error)) say(texts.changedReloaded);
    },
  });

  function run(next: JobChange) {
    setNotice(null);
    change.mutate(next, showResult(next.action));
  }

  const isRunning = (action: Action) => change.isPending && change.variables.action === action;
  const problem = change.error && !isJobChanged(change.error) ? errorText(change.error, strings) : null;
  const withUnanswered = (text: string, unanswered: string) =>
    applications.unanswered > 0 ? `${text}\n\n${fill(unanswered, { count: applications.unanswered })}` : text;

  const link = (action: keyof typeof texts.actions, onPress: () => void, busy = false) => (
    <Button variant="link" label={texts.actions[action]} accessibilityLabel={`${texts.actions[action]}: ${job.title}`} busy={busy} onPress={onPress} />
  );

  return (
    <>
      <View style={styles.actions}>
        {job.status === "ACTIVE" && link("view", () => router.push(`/job/${job.id}`))}
        {can.edit && link("edit", () => router.push(`/my-job/${job.id}`))}
        {can.reactivate && link("reactivate", () => (oneDay ? ask("reactivate") : run({ action: "reactivate", body: {} })), isRunning("reactivate"))}
        {can.reopen && link("reopen", () => run({ action: "reopen" }), isRunning("reopen"))}
        {can.close && link("close", () => ask("close"))}
        {can.complete && link("complete", () => ask("complete"))}
        {can.review && link("review", () => router.push("/reviews"))}
        {link("copy", () => router.push({ pathname: "/my-job/new", params: { from: job.id } }))}
      </View>
      {/* In a sheet the problem is shown there */}
      {(notice ?? (asked ? null : problem)) && (
        <Text variant="small" weight="600" color={problem ? "textError" : "textPrimary"} accessibilityRole={problem ? "alert" : undefined}>
          {notice ?? problem}
        </Text>
      )}
      <ConfirmSheet
        visible={asked === "close"}
        title={texts.closeTitle}
        text={withUnanswered(texts.closeText, texts.closeUnanswered)}
        confirmLabel={texts.closeConfirm}
        keepLabel={texts.keep}
        busy={change.isPending}
        error={problem}
        onConfirm={() => run({ action: "close" })}
        onClose={() => setAsked(null)}
      />
      <ConfirmSheet
        visible={asked === "complete"}
        title={texts.completeTitle}
        text={withUnanswered(texts.completeText, texts.completeUnanswered)}
        confirmLabel={texts.completeConfirm}
        keepLabel={texts.keep}
        busy={change.isPending}
        error={problem}
        onConfirm={() => run({ action: "complete" })}
        onClose={() => setAsked(null)}
      />
      {oneDay && can.reactivate && (
        <ReactivateSheet
          visible={asked === "reactivate"}
          job={job}
          onSend={(body) => change.mutateAsync({ action: "reactivate", body })}
          onDone={() => say(texts.done.reactivate)}
          onJobChanged={() => say(texts.changedReloaded)}
          onClose={() => setAsked(null)}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({ actions: { flexDirection: "row", flexWrap: "wrap", columnGap: spacing.lg } });
