import {
  FORM_FIELD,
  MAX_REPORT_DETAILS,
  REPORT_REASONS,
  REPORT_TARGETS,
  reportBodySchema,
  type ReportReason,
  type ReportTarget,
} from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { api } from "@/api";
import { ApiError } from "@/api/errors";
import { useSession } from "@/auth/session";
import { ChipField } from "@/components/chip-field";
import { EmptyState } from "@/components/empty-state";
import { FormField } from "@/components/form-field";
import { FormFooter } from "@/components/form-footer";
import { LoginPrompt } from "@/components/login-prompt";
import { Screen, useGoBack } from "@/components/screen";
import { Text } from "@/components/text";
import { useForm } from "@/forms/use-form";
import { useStrings } from "@/i18n";

const isTarget = (value: string | undefined): value is ReportTarget =>
  REPORT_TARGETS.some((target) => target === value);

/** Tells the admins about a job, person, review or offer. Whoever is reported does not hear of it */
export default function ReportScreen() {
  const { targetType, targetId, subject, chat } = useLocalSearchParams<{
    targetType: string;
    targetId: string;
    subject?: string;
    chat?: string;
  }>();
  const { report, chats, pageNotFound, pageNotFoundHint } = useStrings();
  const goBack = useGoBack();
  const isUser = useSession().status === "user";
  const [sent, setSent] = useState(false);

  if (!isTarget(targetType) || !targetId) {
    return (
      <Screen back>
        <EmptyState icon="search" title={pageNotFound} text={pageNotFoundHint} />
      </Screen>
    );
  }
  return (
    <Screen back title={sent ? undefined : report.titles[targetType]}>
      {!isUser ? (
        <LoginPrompt icon="flag" text={report.guestText} />
      ) : sent ? (
        <View accessibilityLiveRegion="polite">
          <EmptyState
            icon="check"
            title={report.sentTitle}
            text={report.sentText}
            action={{ label: report.done, onPress: goBack }}
          />
        </View>
      ) : (
        <>
          {subject && (
            <Text variant="bodyStrong" style={styles.subject}>
              {subject}
            </Text>
          )}
          <Text color="textSecondary" style={styles.note}>
            {report.note}
          </Text>
          {chat && (
            <Text color="textSecondary" style={styles.note}>
              {chats.reportNote}
            </Text>
          )}
          <ReportForm targetType={targetType} targetId={targetId} fromChat={Boolean(chat)} onSent={() => setSent(true)} />
        </>
      )}
    </Screen>
  );
}

type ReportFormProps = { targetType: ReportTarget; targetId: string; fromChat: boolean; onSent: () => void };

function ReportForm({ targetType, targetId, fromChat, onSent }: ReportFormProps) {
  const { report } = useStrings();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [refusal, setRefusal] = useState<string | null>(null);
  const form = useForm({
    schema: reportBodySchema,
    submit: async (values: { reason: ReportReason | null; details: string }) => {
      if (!values.reason) return;
      try {
        const body = { reason: values.reason, details: values.details };
        if (fromChat) await api("reportChat", { params: { userId: targetId }, body });
        else await api("createReport", { body: { targetType, targetId, ...body } });
      } catch (error) {
        // The general texts for these would not say what the matter is
        if (error instanceof ApiError && error.code === "NOT_FOUND") setRefusal(report.notAvailable);
        else if (error instanceof ApiError && error.fields.targetId) setRefusal(report.ownContent);
        throw error;
      }
    },
    fields: ["reason", "details"],
  });

  function send() {
    setRefusal(null);
    form.send({ targetType, targetId, reason, details } as { reason: ReportReason | null; details: string }, {
      onSuccess: onSent,
    });
  }

  return (
    <>
      <ChipField
        label={report.reason}
        options={REPORT_REASONS.map((value) => ({ value, label: report.reasons[value] }))}
        isSelected={(value) => reason === value}
        onPress={(value) => {
          setReason(value);
          form.clearFieldError("reason");
        }}
        error={form.fieldError("reason") && report.reasonRequired}
      />
      <FormField
        multiline
        label={report.details}
        hint={report.detailsHint}
        error={form.fieldError("details")}
        value={details}
        onChangeText={(text) => {
          setDetails(text);
          form.clearFieldError("details");
          form.clearFieldError(FORM_FIELD);
        }}
        maxLength={MAX_REPORT_DETAILS}
      />
      <FormFooter error={refusal ?? form.formError} submitLabel={report.submit} busy={form.pending} onSubmit={send} />
    </>
  );
}

const styles = StyleSheet.create({
  subject: { marginTop: spacing.sm },
  note: { marginTop: spacing.xs },
});
