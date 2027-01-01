import { codeResetBodySchema, type BodyOf } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet } from "react-native";

import { api } from "@/api";
import { useIsOnline } from "@/api/query-client";
import { EmptyState } from "@/components/empty-state";
import { FormField, PasswordField } from "@/components/form-field";
import { FormFooter } from "@/components/form-footer";
import { LoadProblem } from "@/components/problem";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { useForm } from "@/forms/use-form";
import { useStrings } from "@/i18n";
import { useConfig } from "@/jobs/queries";
import { CodeField, OpenWhatsApp } from "@/phone-code/get-code";

const resetPassword = (body: BodyOf<"resetPasswordWithCode">) => api("resetPasswordWithCode", { body });
const empty = { phone: "", code: "", newPassword: "" };

/** A new password for someone who can write from the account's WhatsApp number */
export default function ResetWithCodeScreen() {
  const { auth, phoneCode: texts } = useStrings();
  const router = useRouter();
  const online = useIsOnline();
  const config = useConfig();
  const whatsapp = config.data?.whatsapp;
  const [values, setValues] = useState(empty);
  const [done, setDone] = useState(false);
  const form = useForm({ schema: codeResetBodySchema, submit: resetPassword, fields: ["phone", "code", "newPassword"] });

  const field = (name: keyof typeof empty) => ({
    value: values[name],
    onChangeText: (value: string) => {
      setValues((current) => ({ ...current, [name]: value }));
      form.clearFieldError(name);
    },
    error: form.fieldError(name),
  });

  if (done) {
    return (
      <Screen>
        <EmptyState
          icon="check"
          title={texts.done}
          text={texts.doneText}
          action={{ label: auth.submitLogin, onPress: () => router.dismissTo("/login") }}
        />
      </Screen>
    );
  }

  return (
    <Screen back title={texts.resetTitle}>
      {whatsapp ? (
        <>
          <OpenWhatsApp whatsapp={whatsapp} />
          <FormField
            label={texts.phone}
            hint={texts.phoneHint}
            {...field("phone")}
            autoComplete="tel"
            textContentType="telephoneNumber"
            keyboardType="phone-pad"
          />
          <CodeField codeMinutes={whatsapp.codeMinutes} {...field("code")} />
          <PasswordField
            label={texts.newPassword}
            hint={auth.passwordHint}
            {...field("newPassword")}
            autoComplete="new-password"
            textContentType="newPassword"
          />
          <FormFooter
            error={form.formError}
            submitLabel={texts.savePassword}
            busy={form.pending}
            onSubmit={() => form.send(values, { onSuccess: () => setDone(true) })}
          />
          <Text variant="small" color="textSecondary" style={styles.note}>
            {texts.noCode}
          </Text>
        </>
      ) : config.data ? (
        <EmptyState icon="call" title={texts.unavailable} text={texts.noCode} />
      ) : (
        <LoadProblem error={config.error} loading={online && config.isLoading} onRetry={config.refetch} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ note: { marginTop: spacing.lg } });
