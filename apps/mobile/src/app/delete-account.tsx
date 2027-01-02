import { deleteMeBodySchema } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { deleteAccount } from "@/auth/actions";
import { useSession } from "@/auth/session";
import { useSideTexts } from "@/auth/side-texts";
import { Button } from "@/components/button";
import { Checkbox } from "@/components/checkbox";
import { EmptyState } from "@/components/empty-state";
import { PasswordField } from "@/components/form-field";
import { FormFooter } from "@/components/form-footer";
import { LoginPrompt } from "@/components/login-prompt";
import { Screen, useGoBack } from "@/components/screen";
import { Text } from "@/components/text";
import { useForm } from "@/forms/use-form";
import { useStrings } from "@/i18n";

export default function DeleteAccountScreen() {
  const { deleteAccount: texts } = useStrings();
  const sideTexts = useSideTexts();
  const router = useRouter();
  const isUser = useSession().status === "user";
  const [deleted, setDeleted] = useState(false);

  function browse() {
    router.dismissTo("/");
  }

  if (deleted) {
    return (
      <Screen>
        <View accessibilityLiveRegion="polite">
          <EmptyState
            icon="check"
            title={texts.doneTitle}
            text={sideTexts.deleted}
            action={{ label: sideTexts.browse, onPress: browse }}
          />
        </View>
      </Screen>
    );
  }
  return (
    <Screen back title={texts.title}>
      {isUser ? <DeleteForm onDeleted={() => setDeleted(true)} /> : <LoginPrompt icon="person" text={sideTexts.loginText} />}
    </Screen>
  );
}

function DeleteForm({ onDeleted }: { onDeleted: () => void }) {
  const { deleteAccount: texts } = useStrings();
  const { consequences } = useSideTexts();
  const goBack = useGoBack();
  const [password, setPassword] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const form = useForm({
    schema: deleteMeBodySchema,
    submit: async (body: { confirm: boolean; password: string }) => {
      if (!body.confirm) return;
      await deleteAccount({ confirm: true, password: body.password }, onDeleted);
    },
    fields: ["confirm", "password"],
  });

  return (
    <>
      <Text weight="600" style={styles.irreversible}>
        {texts.irreversible}
      </Text>
      <View style={styles.list}>
        {consequences.map((consequence) => (
          <View key={consequence} style={styles.line}>
            <Text color="textSecondary" aria-hidden>
              •
            </Text>
            <Text color="textSecondary" style={styles.lineText}>
              {consequence}
            </Text>
          </View>
        ))}
      </View>
      <PasswordField
        label={texts.password}
        value={password}
        onChangeText={(text) => {
          setPassword(text);
          form.clearFieldError("password");
        }}
        error={form.fieldError("password")}
        autoComplete="current-password"
        textContentType="password"
      />
      <Checkbox
        label={texts.confirm}
        checked={confirmed}
        error={form.fieldError("confirm")}
        onPress={() => {
          setConfirmed(!confirmed);
          form.clearFieldError("confirm");
        }}
      />
      <FormFooter
        error={form.formError}
        submitLabel={texts.submit}
        busy={form.pending}
        onSubmit={() => form.send({ confirm: confirmed, password })}
      />
      <View style={styles.keep}>
        <Button variant="quiet" label={texts.keep} disabled={form.pending} onPress={goBack} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  irreversible: { marginTop: spacing.md },
  list: { gap: spacing.xs, marginTop: spacing.sm, marginBottom: spacing.sm },
  line: { flexDirection: "row", gap: spacing.xs },
  lineText: { flex: 1 },
  keep: { marginTop: spacing.sm },
});
