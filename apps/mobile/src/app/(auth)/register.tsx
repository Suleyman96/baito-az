import { registerBodySchema } from "@baito/contracts";
import { radius, size, spacing } from "@baito/tokens";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Linking, Pressable, StyleSheet, View } from "react-native";

import { websiteUrl } from "@/api/config";
import { register } from "@/auth/actions";
import { useAfterLogin, useAuthForm } from "@/auth/use-auth-form";
import { Button } from "@/components/button";
import { FormField, PasswordField } from "@/components/form-field";
import { FormFooter } from "@/components/form-footer";
import { Icon } from "@/components/icon";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { WebsiteOnly } from "@/components/website-only";
import { useLanguage, useStrings } from "@/i18n";
import { useTheme } from "@/theme/theme";

const fields = ["name", "email", "phone", "password", "acceptTerms"] as const;
type TextFieldName = Exclude<(typeof fields)[number], "acceptTerms">;

export default function RegisterScreen() {
  const { auth } = useStrings();
  const language = useLanguage();
  const router = useRouter();
  const [values, setValues] = useState<Record<TextFieldName, string>>({ name: "", email: "", phone: "", password: "" });
  const [accepted, setAccepted] = useState(false);
  const { finish, websiteOnly } = useAfterLogin();
  const form = useAuthForm({ schema: registerBodySchema, submit: register, fields });

  // The schema takes only true; without the tick it answers termsRequired before anything is sent
  const submit = () => form.send({ ...values, acceptTerms: accepted as true }, { onSuccess: finish });
  const field = (name: TextFieldName) => ({
    value: values[name],
    onChangeText: (value: string) => {
      setValues((current) => ({ ...current, [name]: value }));
      form.clearFieldError(name);
    },
    error: form.fieldError(name),
  });
  const openPage = (page: string) => Linking.openURL(`${websiteUrl}/${language}/${page}`);

  if (websiteOnly) return <WebsiteOnly />;

  return (
    <Screen back title={auth.registerTitle}>
      <Text color="textSecondary" style={styles.intro}>
        {auth.registerText}
      </Text>
      <FormField label={auth.name} {...field("name")} autoComplete="name" textContentType="name" autoCapitalize="words" />
      <FormField
        label={auth.email}
        {...field("email")}
        autoComplete="email"
        textContentType="emailAddress"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
      />
      <FormField
        label={auth.phone}
        hint={auth.phoneHint}
        {...field("phone")}
        autoComplete="tel"
        textContentType="telephoneNumber"
        keyboardType="phone-pad"
      />
      <Text variant="small" color="textSecondary">
        {auth.contactHint}
      </Text>
      <PasswordField
        label={auth.password}
        hint={auth.passwordHint}
        {...field("password")}
        autoComplete="new-password"
        textContentType="newPassword"
      />
      <TermsCheckbox
        label={auth.acceptTerms}
        checked={accepted}
        error={form.fieldError("acceptTerms")}
        onPress={() => {
          setAccepted(!accepted);
          form.clearFieldError("acceptTerms");
        }}
      />
      <View style={styles.links}>
        <Button variant="link" label={auth.termsLink} onPress={() => openPage("terms")} />
        <Button variant="link" label={auth.privacyLink} onPress={() => openPage("privacy-policy")} />
      </View>
      <FormFooter error={form.formError} submitLabel={auth.submitRegister} busy={form.pending} onSubmit={submit} />
      <View style={styles.other}>
        <Text color="textSecondary">{auth.haveAccount}</Text>
        <Button variant="link" label={auth.submitLogin} onPress={() => router.replace("/login")} />
      </View>
      <Text variant="small" color="textSecondary" style={styles.employers}>
        {auth.employerHint}
      </Text>
    </Screen>
  );
}

type TermsCheckboxProps = { label: string; checked: boolean; error?: string; onPress: () => void };

function TermsCheckbox({ label, checked, error, onPress }: TermsCheckboxProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.terms}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        aria-checked={checked}
        accessibilityLabel={label}
        onPress={onPress}
        style={({ pressed }) => [styles.checkbox, pressed && styles.pressed]}
      >
        <View
          style={[
            styles.box,
            { borderColor: error ? colors.borderError : checked ? colors.actionPrimary : colors.borderControl },
            checked && { backgroundColor: colors.actionPrimary },
          ]}
        >
          {checked && <Icon name="check" size={18} color={colors.onActionPrimary} strokeWidth={3} />}
        </View>
        <Text variant="label" weight="500" style={styles.checkboxLabel}>
          {label}
        </Text>
      </Pressable>
      {error && (
        <Text variant="small" color="textError" accessibilityRole="alert">
          {error}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { marginTop: spacing.xs },
  terms: { marginTop: spacing.md },
  checkbox: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: size.touchTarget },
  box: { width: 24, height: 24, borderRadius: radius.small / 2, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  checkboxLabel: { flex: 1 },
  links: { flexDirection: "row", flexWrap: "wrap", columnGap: spacing.lg, marginBottom: -spacing.sm },
  other: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    columnGap: spacing.xs,
    marginTop: spacing.sm,
  },
  employers: { textAlign: "center", marginTop: spacing.xs },
  pressed: { opacity: 0.7 },
});
