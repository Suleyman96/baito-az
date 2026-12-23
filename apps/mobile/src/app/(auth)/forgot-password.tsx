import { passwordResetBodySchema, type BodyOf } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useState } from "react";
import { StyleSheet } from "react-native";

import { api } from "@/api";
import { useAuthForm } from "@/auth/use-auth-form";
import { EmptyState } from "@/components/empty-state";
import { FormField } from "@/components/form-field";
import { FormFooter } from "@/components/form-footer";
import { Screen, useGoBack } from "@/components/screen";
import { Text } from "@/components/text";
import { fill, useLanguage, useStrings } from "@/i18n";

const requestReset = (body: BodyOf<"requestPasswordReset">) => api("requestPasswordReset", { body });

export default function ForgotPasswordScreen() {
  const { auth } = useStrings();
  const language = useLanguage();
  const goBack = useGoBack();
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const form = useAuthForm({ schema: passwordResetBodySchema, submit: requestReset, fields: ["email"] });
  const submit = () => form.send({ email, locale: language }, { onSuccess: () => setSentTo(email.trim()) });

  if (sentTo) {
    return (
      <Screen back>
        <EmptyState
          icon="send"
          title={auth.forgotSentTitle}
          text={fill(auth.forgotSentText, { email: sentTo })}
          action={{ label: auth.backToLogin, onPress: goBack }}
        />
      </Screen>
    );
  }

  return (
    <Screen back title={auth.forgotTitle}>
      <Text color="textSecondary" style={styles.intro}>
        {auth.forgotText}
      </Text>
      <FormField
        label={auth.email}
        value={email}
        onChangeText={(value) => {
          setEmail(value);
          form.clearFieldError("email");
        }}
        error={form.fieldError("email")}
        autoComplete="email"
        textContentType="emailAddress"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="send"
        onSubmitEditing={submit}
      />
      <FormFooter error={form.formError} submitLabel={auth.submitForgot} busy={form.pending} onSubmit={submit} />
      <Text variant="small" color="textSecondary" style={styles.phoneOnly}>
        {auth.phoneOnly}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { marginTop: spacing.xs },
  phoneOnly: { marginTop: spacing.lg },
});
