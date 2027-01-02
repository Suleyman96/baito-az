import { loginBodySchema } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { StyleSheet, View, type TextInputInstance } from "react-native";

import { logIn } from "@/auth/actions";
import { useSession } from "@/auth/session";
import { useSideTexts } from "@/auth/side-texts";
import { useAfterLogin } from "@/auth/use-after-login";
import { Button } from "@/components/button";
import { FormField, PasswordField } from "@/components/form-field";
import { FormFooter } from "@/components/form-footer";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { WebsiteOnly } from "@/components/website-only";
import { useForm } from "@/forms/use-form";
import { useStrings } from "@/i18n";

export default function LoginScreen() {
  const { auth } = useStrings();
  const { loginText } = useSideTexts();
  const router = useRouter();
  const session = useSession();
  const passwordInput = useRef<TextInputInstance>(null);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const { finish, websiteOnly } = useAfterLogin();
  // An empty field is reported as a wrong login, like the server does, so there is nothing to say at the fields
  const form = useForm({ schema: loginBodySchema, submit: logIn, fields: [] });
  const submit = () => form.send({ identifier, password }, { onSuccess: finish });

  if (websiteOnly) return <WebsiteOnly />;

  return (
    <Screen back title={auth.loginTitle}>
      <Text color="textSecondary" style={styles.intro}>
        {session.status === "guest" && session.ended ? auth.ended : loginText}
      </Text>
      <FormField
        label={auth.identifier}
        value={identifier}
        onChangeText={setIdentifier}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username"
        textContentType="username"
        keyboardType="email-address"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => passwordInput.current?.focus()}
      />
      <PasswordField
        ref={passwordInput}
        label={auth.password}
        value={password}
        onChangeText={setPassword}
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      <View style={styles.forgot}>
        <Button variant="link" label={auth.forgotLink} onPress={() => router.push("/forgot-password")} />
      </View>
      <FormFooter error={form.formError} submitLabel={auth.submitLogin} busy={form.pending} onSubmit={submit} />
      <View style={styles.other}>
        <Text color="textSecondary">{auth.noAccount}</Text>
        <Button variant="link" label={auth.submitRegister} onPress={() => router.replace("/register")} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { marginTop: spacing.xs },
  forgot: { alignItems: "flex-start", marginTop: spacing.xxs, marginBottom: -spacing.sm },
  other: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    columnGap: spacing.xs,
    marginTop: spacing.sm,
  },
});
