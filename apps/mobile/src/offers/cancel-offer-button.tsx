import { useState } from "react";
import { AccessibilityInfo } from "react-native";

import { errorText } from "@/api/errors";
import { Button } from "@/components/button";
import { ConfirmSheet } from "@/components/confirm-sheet";
import { useStrings } from "@/i18n";

import { useCancelOffer } from "./queries";
import { useCancelSentOffer } from "./sent-queries";

type CancelOfferButtonProps = { offerId: string; name: string };

/** Calls off an accepted offer after asking, while the work has not started */
export function CancelOfferButton(props: CancelOfferButtonProps) {
  return <CancelButton {...props} cancel={useCancelOffer()} note={useStrings().offers.cancelNote} />;
}

/** The same for the employer who sent it */
export function CancelSentOfferButton(props: CancelOfferButtonProps) {
  const { sent } = useStrings().workers;
  return <CancelButton {...props} cancel={useCancelSentOffer()} note={sent.cancelNote} closedText={sent.closed} />;
}

type CancelButtonProps = CancelOfferButtonProps & {
  cancel: ReturnType<typeof useCancelOffer> | ReturnType<typeof useCancelSentOffer>;
  /** What happens then */
  note: string;
  /** Instead of the usual words when it is too late */
  closedText?: string;
};

function CancelButton({ offerId, name, cancel, note, closedText }: CancelButtonProps) {
  const strings = useStrings();
  const { offers: texts } = strings;
  const [asking, setAsking] = useState(false);
  const errorStrings = closedText
    ? { ...strings, fieldErrors: { ...strings.fieldErrors, offerClosed: closedText } }
    : strings;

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
        text={note}
        confirmLabel={texts.cancelConfirm}
        keepLabel={texts.cancelKeep}
        busy={cancel.isPending}
        error={cancel.error && errorText(cancel.error, errorStrings)}
        onConfirm={confirm}
        onClose={() => setAsking(false)}
      />
    </>
  );
}
