import { passwordResetBodySchema, type BodyOf } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { api } from "@/api";
import { Button } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { FormField } from "@/components/form-field";
import { FormFooter } from "@/components/form-footer";
import { Screen, useGoBack } from "@/components/screen";
import { Text } from "@/components/text";
import { useForm } from "@/forms/use-form";
import { fill, useLanguage, useStrings } from "@/i18n";
import { useConfig } from "@/jobs/queries";

const requestReset = (body: BodyOf<"requestPasswordReset">) => api("requestPasswordReset", { body });

export default function ForgotPasswordScreen() {
  const { auth, phoneCode } = useStrings();
  const router = useRouter();
  const canUseWhatsApp = Boolean(useConfig().data?.whatsapp);
  const language = useLanguage();
  const goBack = useGoBack();
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const form = useForm({ schema: passwordResetBodySchema, submit: requestReset, fields: ["email"] });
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
      {canUseWhatsApp && (
        <View style={styles.whatsapp}>
          <Text variant="small" color="textSecondary">
            {auth.phoneOnly}
          </Text>
          <Button variant="quiet" label={phoneCode.resetLink} onPress={() => router.push("/reset-with-code")} />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { marginTop: spacing.xs },
  whatsapp: { gap: spacing.sm, marginTop: spacing.xxl },
});
