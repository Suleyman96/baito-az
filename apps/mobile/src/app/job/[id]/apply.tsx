import { FORM_FIELD, MAX_APPLICATION_MESSAGE } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { ApiError, errorText, fieldErrorText } from "@/api/errors";
import { useIsOnline } from "@/api/query-client";
import type { Job } from "@/api/responses";
import { useApply } from "@/applications/queries";
import { canApply } from "@/applications/status";
import { SeekerOnly } from "@/auth/seeker-only";
import { useSession } from "@/auth/session";
import { Button } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { FormField } from "@/components/form-field";
import { LoginPrompt } from "@/components/login-prompt";
import { Pay } from "@/components/pay";
import { LoadProblem } from "@/components/problem";
import { Screen, useGoBack } from "@/components/screen";
import { Text } from "@/components/text";
import { fill, useStrings } from "@/i18n";
import { useJob } from "@/jobs/queries";
import { useMe } from "@/me/queries";
import { ResumeField } from "@/me/resume-field";
import { PushPrompt } from "@/push/push-prompt";

export default function ApplyScreen() {
  return (
    <SeekerOnly>
      <ApplyContent />
    </SeekerOnly>
  );
}

function ApplyContent() {
  const { id } = useLocalSearchParams<"/job/[id]/apply">();
  const strings = useStrings();
  const session = useSession();
  const online = useIsOnline();
  const { data: job, error, isLoading, refetch } = useJob(id);

  const sent = session.status === "user" && job !== undefined && !canApply(job.myApplication);

  return (
    <Screen back title={sent ? undefined : strings.job.apply}>
      {session.status !== "user" ? (
        <LoginPrompt icon="send" text={strings.apply.guestText} />
      ) : !job ? (
        <LoadProblem error={error} loading={online && isLoading} onRetry={refetch} />
      ) : sent ? (
        <Sent />
      ) : (
        <ApplyForm job={job} />
      )}
    </Screen>
  );
}

function ApplyForm({ job }: { job: Job }) {
  const strings = useStrings();
  const { apply: texts } = strings;
  const online = useIsOnline();
  const me = useMe();
  const apply = useApply(job.id);
  const [message, setMessage] = useState("");
  const [resumeMissing, setResumeMissing] = useState(false);

  const fields = apply.error instanceof ApiError ? apply.error.fields : {};
  const needsResume = resumeMissing || fields[FORM_FIELD] === "resumeRequired";
  const formError = apply.error && !fields.message && !needsResume ? errorText(apply.error, strings) : null;

  function send(hasResume: boolean) {
    if (job.resumeRequired && !hasResume) return setResumeMissing(true);
    apply.mutate({ message });
  }

  return (
    <>
      <View style={styles.job}>
        <Text variant="title">{job.title}</Text>
        <Text color="textSecondary">{job.company.name}</Text>
        <Pay job={job} variant="bodyStrong" />
      </View>
      <FormField
        label={texts.message}
        hint={texts.messageHint}
        error={fields.message && fieldErrorText(fields.message, strings)}
        value={message}
        onChangeText={setMessage}
        multiline
        maxLength={MAX_APPLICATION_MESSAGE}
      />
      {message.length > MAX_APPLICATION_MESSAGE * 0.8 && (
        <Text variant="small" color="textSecondary" style={styles.counter}>
          {fill(texts.characters, { count: message.length, most: MAX_APPLICATION_MESSAGE })}
        </Text>
      )}
      <Text variant="label" weight="600" accessibilityRole="header" style={styles.label}>
        {job.resumeRequired ? strings.resume.title : texts.resumeOptional}
      </Text>
      {me.data ? (
        <>
          <ResumeField
            resume={me.data.resume}
            hint={strings.resume.hint}
            error={needsResume ? strings.fieldErrors.resumeRequired : undefined}
            onChange={() => {
              setResumeMissing(false);
              if (needsResume) apply.reset();
            }}
          />
          <Text variant="small" color="textSecondary" style={styles.note}>
            {me.data.resume ? texts.resumeSent : texts.whatIsSent}
          </Text>
        </>
      ) : (
        <LoadProblem error={me.error} loading={online && me.isLoading} onRetry={me.refetch} />
      )}
      <View style={styles.submit}>
        {formError && (
          <Text color="textError" accessibilityRole="alert">
            {formError}
          </Text>
        )}
        <Button
          label={texts.submit}
          disabled={!me.data}
          busy={apply.isPending}
          onPress={() => send(Boolean(me.data?.resume))}
        />
      </View>
    </>
  );
}

function Sent() {
  const { apply: texts, applications } = useStrings();
  const router = useRouter();
  const goBack = useGoBack();

  function openApplications() {
    router.dismissAll();
    router.navigate("/applications");
  }

  return (
    <View accessibilityLiveRegion="polite">
      <EmptyState
        icon="check"
        title={texts.sentTitle}
        text={texts.sentText}
        action={{ label: applications.title, onPress: openApplications }}
      />
      <PushPrompt onlyNew />
      <Button variant="quiet" label={texts.backToJob} onPress={goBack} />
    </View>
  );
}

const styles = StyleSheet.create({
  job: { gap: 2, marginTop: spacing.md },
  counter: { textAlign: "right" },
  label: { marginTop: spacing.lg, marginBottom: 6 },
  note: { marginTop: spacing.xs },
  submit: { gap: spacing.sm, marginTop: spacing.xl },
});
