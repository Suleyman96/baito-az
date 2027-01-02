import { spacing } from "@baito/tokens";
import { useState } from "react";
import { AccessibilityInfo, StyleSheet, View } from "react-native";

import { errorText } from "@/api/errors";
import type { ReceivedApplicationDetail } from "@/api/responses";
import { Button } from "@/components/button";
import { ConfirmSheet } from "@/components/confirm-sheet";
import { Text } from "@/components/text";
import { useStrings } from "@/i18n";

import { useAnswerApplication } from "./queries";

type Answer = "ACCEPTED" | "REJECTED";

/** Hiring the applicant or not, and changing that answer while the server allows it */
export function AnswerApplication({
  application: { id, status, canAccept, canReject },
}: {
  application: ReceivedApplicationDetail;
}) {
  const strings = useStrings();
  const { hiring: texts } = strings;
  const answer = useAnswerApplication(id);
  const [asking, setAsking] = useState<Answer | null>(null);
  const answered = status === "ACCEPTED" || status === "REJECTED";

  function send(next: Answer) {
    answer.mutate(next, {
      onSuccess: () =>
        AccessibilityInfo.announceForAccessibility(next === "ACCEPTED" ? texts.accepted : texts.rejected),
      // Also after a failure, which is explained on the screen: what can be done may have changed
      onSettled: () => setAsking(null),
    });
  }

  function ask(next: Answer) {
    answer.reset();
    setAsking(next);
  }

  const error = answer.error && (
    <Text color="textError" accessibilityRole="alert">
      {errorText(answer.error, strings)}
    </Text>
  );
  const sheet = (
    <ConfirmSheet
      visible={asking !== null}
      title={asking === "ACCEPTED" ? texts.acceptTitle : texts.rejectTitle}
      text={answered ? texts.changeNote : texts.rejectNote}
      confirmLabel={asking === "ACCEPTED" ? texts.accept : texts.rejectConfirm}
      busy={answer.isPending}
      onConfirm={() => asking && send(asking)}
      onClose={() => setAsking(null)}
    />
  );

  if (answered) {
    const accepted = status === "ACCEPTED";
    const canChange = accepted ? canReject : canAccept;
    return (
      <View style={styles.answer}>
        <Text weight="600">{accepted ? texts.accepted : texts.rejected}</Text>
        {error}
        {canChange ? (
          <View style={styles.change}>
            <Button variant="link" label={texts.changeAnswer} onPress={() => ask(accepted ? "REJECTED" : "ACCEPTED")} />
          </View>
        ) : (
          <Text variant="small" color="textSecondary">
            {accepted ? texts.statusLocked : texts.acceptClosed}
          </Text>
        )}
        {sheet}
      </View>
    );
  }
  // Also for a status that was added later: the server says what can be done with it
  if (!canAccept && !canReject) return error;
  return (
    <View style={styles.answer}>
      <Text variant="title" accessibilityRole="header">
        {texts.question}
      </Text>
      {error}
      {canAccept ? (
        <Button label={texts.accept} busy={answer.isPending && asking === null} onPress={() => send("ACCEPTED")} />
      ) : (
        <Text color="textSecondary">{texts.acceptClosed}</Text>
      )}
      {canReject && (
        <Button variant="quiet" label={texts.reject} disabled={answer.isPending} onPress={() => ask("REJECTED")} />
      )}
      {sheet}
    </View>
  );
}

const styles = StyleSheet.create({
  answer: { gap: spacing.sm, marginTop: spacing.xl },
  change: { alignItems: "flex-start" },
});
