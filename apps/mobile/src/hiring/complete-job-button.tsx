import { useState } from "react";
import { AccessibilityInfo } from "react-native";

import { errorText } from "@/api/errors";
import { Button } from "@/components/button";
import { ConfirmSheet } from "@/components/confirm-sheet";
import { useStrings } from "@/i18n";

import { useCompleteJob } from "./queries";

type CompleteJobButtonProps = {
  jobId: string;
  title: string;
  /** Someone still waits for an answer, and can no longer be hired afterwards */
  unanswered: boolean;
};

/** Says that the work is done, after asking */
export function CompleteJobButton({ jobId, title, unanswered }: CompleteJobButtonProps) {
  const strings = useStrings();
  const { hiring: texts } = strings;
  const [asking, setAsking] = useState(false);
  const complete = useCompleteJob();

  function confirm() {
    complete.mutate(jobId, {
      onSuccess: () => {
        setAsking(false);
        AccessibilityInfo.announceForAccessibility(texts.completed);
      },
    });
  }

  return (
    <>
      <Button
        variant="quiet"
        label={texts.complete}
        accessibilityLabel={`${texts.complete}: ${title}`}
        onPress={() => {
          complete.reset();
          setAsking(true);
        }}
      />
      <ConfirmSheet
        visible={asking}
        title={texts.completeTitle}
        text={[unanswered && texts.completeAcceptFirst, texts.completeNote].filter(Boolean).join("\n\n")}
        confirmLabel={texts.completeConfirm}
        busy={complete.isPending}
        error={complete.error && errorText(complete.error, strings)}
        onConfirm={confirm}
        onClose={() => setAsking(false)}
      />
    </>
  );
}
