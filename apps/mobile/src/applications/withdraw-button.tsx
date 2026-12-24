import { useState } from "react";
import { AccessibilityInfo } from "react-native";

import { errorText } from "@/api/errors";
import { Button } from "@/components/button";
import { ConfirmSheet } from "@/components/confirm-sheet";
import { useStrings } from "@/i18n";

import { useWithdraw } from "./queries";

type WithdrawButtonProps = { applicationId: string; job: { id: string; title: string } };

/** Takes the application back after asking. The new status then shows wherever the application is */
export function WithdrawButton({ applicationId, job }: WithdrawButtonProps) {
  const strings = useStrings();
  const { applications: texts } = strings;
  const [asking, setAsking] = useState(false);
  const withdraw = useWithdraw(job.id);

  function confirm() {
    withdraw.mutate(applicationId, {
      onSuccess: () => {
        setAsking(false);
        AccessibilityInfo.announceForAccessibility(texts.withdrawn);
      },
    });
  }

  return (
    <>
      <Button
        variant="link"
        label={texts.withdraw}
        accessibilityLabel={`${texts.withdraw}: ${job.title}`}
        onPress={() => {
          withdraw.reset();
          setAsking(true);
        }}
      />
      <ConfirmSheet
        visible={asking}
        title={texts.withdrawTitle}
        text={texts.withdrawText}
        confirmLabel={texts.withdrawConfirm}
        busy={withdraw.isPending}
        error={withdraw.error && errorText(withdraw.error, strings)}
        onConfirm={confirm}
        onClose={() => setAsking(false)}
      />
    </>
  );
}
