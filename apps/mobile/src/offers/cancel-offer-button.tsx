import { useState } from "react";
import { AccessibilityInfo } from "react-native";

import { errorText } from "@/api/errors";
import { Button } from "@/components/button";
import { ConfirmSheet } from "@/components/confirm-sheet";
import { useStrings } from "@/i18n";

import { useCancelOffer } from "./queries";

/** Calls off an accepted offer after asking, while the work has not started */
export function CancelOfferButton({ offerId, name }: { offerId: string; name: string }) {
  const strings = useStrings();
  const { offers: texts } = strings;
  const [asking, setAsking] = useState(false);
  const cancel = useCancelOffer();

  function confirm() {
    cancel.mutate(offerId, {
      onSuccess: () => {
        setAsking(false);
        AccessibilityInfo.announceForAccessibility(texts.cancelled);
      },
    });
  }

  return (
    <>
      <Button
        variant="link"
        label={texts.cancel}
        accessibilityLabel={`${texts.cancel}: ${name}`}
        onPress={() => {
          cancel.reset();
          setAsking(true);
        }}
      />
      <ConfirmSheet
        visible={asking}
        title={texts.cancelTitle}
        text={texts.cancelNote}
        confirmLabel={texts.cancelConfirm}
        keepLabel={texts.cancelKeep}
        busy={cancel.isPending}
        error={cancel.error && errorText(cancel.error, strings)}
        onConfirm={confirm}
        onClose={() => setAsking(false)}
      />
    </>
  );
}
