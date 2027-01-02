import { FORM_FIELD, MAX_OFFER_REPLY, offerReplyBodySchema, type BodyOf } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { AccessibilityInfo, StyleSheet, View } from "react-native";

import { useIsOnline } from "@/api/query-client";
import type { ReceivedOffer } from "@/api/responses";
import { SeekerOnly } from "@/auth/seeker-only";
import { useSession } from "@/auth/session";
import { Button } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { FormField } from "@/components/form-field";
import { LoginPrompt } from "@/components/login-prompt";
import { LoadProblem } from "@/components/problem";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { useForm } from "@/forms/use-form";
import { useUnsavedChanges } from "@/forms/use-unsaved-changes";
import { useStrings } from "@/i18n";
import { OfferDetails } from "@/offers/offer-details";
import { useOffers, useReplyToOffer } from "@/offers/queries";

/** Accepting or declining an offer from the list */
export default function OfferReplyScreen() {
  return (
    <SeekerOnly instead="/sent-offers">
      <OfferReplyContent />
    </SeekerOnly>
  );
}

function OfferReplyContent() {
  const { id } = useLocalSearchParams<"/offers/[id]">();
  const { offers: texts } = useStrings();
  const online = useIsOnline();
  const isUser = useSession().status === "user";
  const { data, error, isLoading, refetch } = useOffers();
  const offer = data?.find((item) => item.id === id);
  // Stays while the answer to it arrives
  const [start, setStart] = useState<ReceivedOffer | null>(null);
  if (!start && offer?.status === "PENDING") setStart(offer);

  return (
    <Screen back title={texts.answerTitle}>
      {!isUser ? (
        <LoginPrompt icon="briefcase" text={texts.guestText} />
      ) : start ? (
        <ReplyForm offer={start} />
      ) : data ? (
        <EmptyState icon="briefcase" title={texts.closed} text={texts.closedText} />
      ) : (
        <LoadProblem error={error} loading={online && isLoading} onRetry={refetch} />
      )}
    </Screen>
  );
}

type Decision = BodyOf<"replyToOffer">["decision"];

function ReplyForm({ offer }: { offer: ReceivedOffer }) {
  const { offers: texts } = useStrings();
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState<Decision | null>(null);
  const { leave, leaveSheet } = useUnsavedChanges(reply.trim() !== "");
  const form = useForm({ schema: offerReplyBodySchema, submit: useReplyToOffer(offer.id), fields: ["reply"] });

  function send(decision: Decision) {
    setSending(decision);
    form.send(
      { decision, reply },
      {
        onSuccess: () => {
          AccessibilityInfo.announceForAccessibility(texts.answered);
          leave();
        },
      },
    );
  }

  return (
    <>
      <View style={styles.offer}>
        <OfferDetails offer={{ ...offer, isNew: false }} />
      </View>
      <FormField
        multiline
        label={texts.reply}
        hint={texts.replyHint}
        error={form.fieldError("reply")}
        value={reply}
        onChangeText={(text) => {
          setReply(text);
          form.clearFieldError("reply");
          form.clearFieldError(FORM_FIELD);
        }}
        maxLength={MAX_OFFER_REPLY}
      />
      <View style={styles.actions}>
        {form.formError && (
          <Text color="textError" accessibilityRole="alert">
            {form.formError}
          </Text>
        )}
        <Text variant="small" color="textSecondary">
          {texts.final}
        </Text>
        <Button
          label={texts.accept}
          busy={form.pending && sending === "ACCEPTED"}
          disabled={form.pending && sending !== "ACCEPTED"}
          onPress={() => send("ACCEPTED")}
        />
        <Button
          variant="quiet"
          label={texts.decline}
          busy={form.pending && sending === "DECLINED"}
          disabled={form.pending && sending !== "DECLINED"}
          onPress={() => send("DECLINED")}
        />
      </View>
      {leaveSheet}
    </>
  );
}

const styles = StyleSheet.create({
  offer: { gap: spacing.sm, marginTop: spacing.lg, marginBottom: spacing.sm },
  actions: { gap: spacing.sm, marginTop: spacing.xl },
});
