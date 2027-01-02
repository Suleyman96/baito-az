import { confirmPhoneBodySchema, type BodyOf, type Me } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet } from "react-native";

import { api } from "@/api";
import { useIsOnline } from "@/api/query-client";
import { useSession } from "@/auth/session";
import { useSideTexts } from "@/auth/side-texts";
import { EmptyState } from "@/components/empty-state";
import { FormFooter } from "@/components/form-footer";
import { LoginPrompt } from "@/components/login-prompt";
import { LoadProblem } from "@/components/problem";
import { Screen, useGoBack } from "@/components/screen";
import { Text } from "@/components/text";
import { useForm } from "@/forms/use-form";
import { fill, useStrings } from "@/i18n";
import { useConfig } from "@/jobs/queries";
import { useKeepMe, useMe } from "@/me/queries";
import { CodeField, OpenWhatsApp } from "@/phone-code/get-code";

const confirmPhone = (body: BodyOf<"confirmPhone">) => api("confirmPhone", { body });

/** Shows with a code from WhatsApp that the account's number is the user's */
export default function ConfirmPhoneScreen() {
  const { phoneCode: texts, profile } = useStrings();
  const { guestText } = useSideTexts();
  const online = useIsOnline();
  const isUser = useSession().status === "user";
  const me = useMe();
  const config = useConfig();
  const error = me.error ?? config.error;
  return (
    <Screen back title={texts.confirmTitle}>
      {!isUser ? (
        <LoginPrompt icon="person" title={profile.guestTitle} text={guestText} />
      ) : me.data && config.data ? (
        <ConfirmForm me={me.data} />
      ) : (
        <LoadProblem
          error={error}
          loading={online && !error}
          onRetry={() => Promise.all([me.refetch(), config.refetch()])}
        />
      )}
    </Screen>
  );
}

function ConfirmForm({ me }: { me: Me }) {
  const { phoneCode: texts, whatsapp: numberTexts, report } = useStrings();
  const router = useRouter();
  const goBack = useGoBack();
  const whatsapp = useConfig().data?.whatsapp;
  const keepMe = useKeepMe();
  const [code, setCode] = useState("");
  const form = useForm({ schema: confirmPhoneBodySchema, submit: confirmPhone, fields: ["code"] });
  const phone = me.codeNumber?.number ?? "";

  if (!me.codeNumber) {
    return (
      <EmptyState
        icon="call"
        title={texts.noNumber}
        text={texts.noNumberText}
        action={{ label: numberTexts.title, onPress: () => router.replace("/whatsapp") }}
      />
    );
  }
  if (me.codeNumber.confirmed) {
    return <EmptyState icon="check" title={fill(texts.confirmed, { phone })} action={{ label: report.done, onPress: goBack }} />;
  }
  if (!whatsapp) return <EmptyState icon="call" title={texts.unavailable} />;

  return (
    <>
      <Text color="textSecondary" style={styles.intro}>
        {fill(texts.confirmText, { phone })}
      </Text>
      <OpenWhatsApp whatsapp={whatsapp} />
      <CodeField
        codeMinutes={whatsapp.codeMinutes}
        value={code}
        onChangeText={(value) => {
          setCode(value);
          form.clearFieldError("code");
        }}
        error={form.fieldError("code")}
      />
      <FormFooter
        error={form.formError}
        submitLabel={texts.confirm}
        busy={form.pending}
        onSubmit={() => form.send({ code }, { onSuccess: (saved) => void keepMe(saved) })}
      />
      <Text variant="small" color="textSecondary" style={styles.note}>
        {texts.confirmNoCode}
      </Text>
    </>
  );
}

const styles = StyleSheet.create({
  intro: { marginTop: spacing.xs },
  note: { marginTop: spacing.lg },
});
