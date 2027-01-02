import { MAX_OFFER_MESSAGE, sendOfferBodySchema } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { ApiError } from "@/api/errors";
import { useIsOnline } from "@/api/query-client";
import type { AnswerOf } from "@/api/responses";
import { useSession } from "@/auth/session";
import { Button } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { FormField } from "@/components/form-field";
import { LoginPrompt } from "@/components/login-prompt";
import { OptionList } from "@/components/option-list";
import { LoadProblem } from "@/components/problem";
import { Screen, useGoBack } from "@/components/screen";
import { SelectField } from "@/components/select-field";
import { Text } from "@/components/text";
import { useForm } from "@/forms/use-form";
import { useUnsavedChanges } from "@/forms/use-unsaved-changes";
import { fill, useStrings } from "@/i18n";
import { useIsEmployer, useSendOffer, useWorkerOffers } from "@/offers/sent-queries";
import { useWorker } from "@/workers/queries";

/** Sends an offer to a worker */
export default function OfferWorkScreen() {
  const { id } = useLocalSearchParams<"/worker/[id]/offer">();
  const { workers } = useStrings();
  const isUser = useSession().status === "user";
  const isEmployer = useIsEmployer();
  const [sent, setSent] = useState(false);
  return (
    <Screen back title={sent ? undefined : workers.offerTitle}>
      {sent ? (
        <Sent />
      ) : isEmployer ? (
        <OfferWork workerId={id} onSent={() => setSent(true)} />
      ) : isUser ? (
        <EmptyState icon="send" title={workers.offer.employersOnly} text={workers.offer.employersOnlyText} />
      ) : (
        <LoginPrompt icon="send" text={workers.offer.guestText} />
      )}
    </Screen>
  );
}

function OfferWork({ workerId, onSent }: { workerId: string; onSent: () => void }) {
  const { workers } = useStrings();
  const { offer: texts } = workers;
  const router = useRouter();
  const online = useIsOnline();
  const worker = useWorker(workerId);
  const offers = useWorkerOffers(workerId);
  // Once the form is open it stays, with what was typed, whatever a newer answer says
  const [open, setOpen] = useState(false);

  const error = worker.error ?? offers.error;
  const browse = { label: texts.browse, onPress: () => router.replace("/workers") };
  const canSend =
    offers.data?.available && !(offers.data.generalWaiting && offers.data.jobs.every((job) => job.waiting));
  if (!open && worker.data && canSend) setOpen(true);

  if (open && worker.data && offers.data) {
    return <OfferForm workerId={workerId} name={worker.data.name} offers={offers.data} onSent={onSent} />;
  }
  if (error instanceof ApiError && error.code === "NOT_FOUND") {
    return <EmptyState icon="person" title={workers.profile.notFound} action={browse} />;
  }
  if (!worker.data || !offers.data) {
    return (
      <LoadProblem
        error={error}
        loading={online && (worker.isLoading || offers.isLoading)}
        onRetry={() => Promise.all([worker.refetch(), offers.refetch()])}
      />
    );
  }
  return offers.data.available ? (
    <EmptyState icon="clock" title={texts.allWaiting} text={texts.allWaitingText} action={browse} />
  ) : (
    <EmptyState icon="person" title={texts.unavailable} text={texts.unavailableText} action={browse} />
  );
}

type OfferFormProps = {
  workerId: string;
  name: string;
  offers: AnswerOf<"getWorkerOffers">;
  onSent: () => void;
};

function OfferForm({ workerId, name, offers, onSent }: OfferFormProps) {
  const strings = useStrings();
  const { offer: texts } = strings.workers;
  const [message, setMessage] = useState("");
  // null: about no job in particular. Nothing is chosen when such an offer already waits
  const [jobId, setJobId] = useState<string | null | undefined>(offers.generalWaiting ? undefined : null);
  const [jobMissing, setJobMissing] = useState(false);
  const { leaveSheet } = useUnsavedChanges(message.trim() !== "");
  const form = useForm({
    schema: sendOfferBodySchema,
    submit: useSendOffer(workerId),
    fields: ["message", "jobId"],
    problemTexts: texts.problems,
  });

  const waitingLabel = (title: string, waiting: boolean) => (waiting ? fill(texts.waiting, { title }) : title);
  const options = [
    { value: null, label: waitingLabel(texts.noJob, offers.generalWaiting), disabled: offers.generalWaiting },
    ...offers.jobs.map(({ id, title, waiting }) => ({ value: id, label: waitingLabel(title, waiting), disabled: waiting })),
  ];
  const chosen = jobId === null ? texts.noJob : offers.jobs.find(({ id }) => id === jobId)?.title;

  function send() {
    setJobMissing(jobId === undefined);
    if (jobId !== undefined) form.send({ message, jobId }, { onSuccess: onSent });
  }

  return (
    <>
      <View style={styles.intro}>
        <Text variant="bodyStrong">{fill(texts.to, { name })}</Text>
        <Text variant="small" color="textSecondary">
          {texts.hint}
        </Text>
      </View>
      {offers.jobs.length > 0 && (
        <SelectField
          label={texts.job}
          value={chosen ?? ""}
          error={jobMissing ? texts.chooseJob : form.fieldError("jobId")}
        >
          {(close) => (
            <OptionList<string | null>
              options={options}
              isSelected={(value) => value === jobId}
              onPress={({ value }) => {
                setJobId(value);
                setJobMissing(false);
                form.clearFieldError("jobId");
                close();
              }}
            />
          )}
        </SelectField>
      )}
      <FormField
        multiline
        label={texts.message}
        hint={texts.messageHint}
        error={form.fieldError("message")}
        value={message}
        onChangeText={(text) => {
          setMessage(text);
          form.clearFieldError("message");
        }}
        maxLength={MAX_OFFER_MESSAGE}
      />
      {message.length > MAX_OFFER_MESSAGE * 0.8 && (
        <Text variant="small" color="textSecondary" style={styles.counter}>
          {fill(strings.apply.characters, { count: message.length, most: MAX_OFFER_MESSAGE })}
        </Text>
      )}
      <View style={styles.submit}>
        {form.formError && (
          <Text color="textError" accessibilityRole="alert">
            {form.formError}
          </Text>
        )}
        <Button label={texts.send} busy={form.pending} onPress={send} />
      </View>
      {leaveSheet}
    </>
  );
}

function Sent() {
  const { workers } = useStrings();
  const { offer: texts } = workers;
  const router = useRouter();
  const goBack = useGoBack();
  return (
    <View accessibilityLiveRegion="polite">
      <EmptyState
        icon="check"
        title={texts.sentTitle}
        text={texts.sentText}
        action={{ label: workers.sentTitle, onPress: () => router.replace("/sent-offers") }}
      />
      <Button variant="quiet" label={texts.backToProfile} onPress={goBack} />
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { gap: spacing.xxs, marginTop: spacing.md },
  counter: { textAlign: "right" },
  submit: { gap: spacing.sm, marginTop: spacing.xl },
});
