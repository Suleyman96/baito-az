import { registerBodySchema } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Linking, StyleSheet, View } from "react-native";

import { websiteUrl } from "@/api/config";
import { register } from "@/auth/actions";
import { useSide } from "@/auth/side";
import { useAfterLogin } from "@/auth/use-after-login";
import { Button } from "@/components/button";
import { ChoiceField } from "@/components/choice-field";
import { Checkbox } from "@/components/checkbox";
import { FormField, PasswordField } from "@/components/form-field";
import { FormFooter } from "@/components/form-footer";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { WebsiteOnly } from "@/components/website-only";
import { useForm } from "@/forms/use-form";
import { fill, useLanguage, useStrings } from "@/i18n";

const fields = ["role", "name", "companyName", "email", "phone", "whatsappPhone", "password", "acceptTerms"] as const;
type TextFieldName = Exclude<(typeof fields)[number], "role" | "acceptTerms">;

export default function RegisterScreen() {
  const { auth, employerAuth, whatsapp, workProfile } = useStrings();
  const language = useLanguage();
  const router = useRouter();
  const [values, setValues] = useState<Record<TextFieldName, string>>({ name: "", companyName: "", email: "", phone: "", whatsappPhone: "", password: "" });
  const [role, setRole] = useState(useSide());
  const [accepted, setAccepted] = useState(false);
  const { finish, websiteOnly } = useAfterLogin();
  const form = useForm({ schema: registerBodySchema, submit: register, fields });

  // The schema takes only true; without the tick it answers termsRequired before anything is sent
  const submit = () => form.send({ ...values, role, companyName: role === "EMPLOYER" ? values.companyName : null, acceptTerms: accepted as true }, { onSuccess: finish });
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
      <ChoiceField
        label={employerAuth.roleQuestion}
        options={[
          { value: "SEEKER", label: employerAuth.roleSeeker },
          { value: "EMPLOYER", label: employerAuth.roleEmployer },
        ]}
        value={role}
        onChange={setRole}
      />
      <FormField
        label={auth.name}
        {...field("name")}
        autoComplete="name"
        textContentType="name"
        autoCapitalize="words"
      />
      {role === "EMPLOYER" && (
        <FormField
          label={fill(workProfile.optional, { field: employerAuth.companyName })}
          hint={employerAuth.companyHint}
          {...field("companyName")}
          autoComplete="organization"
          textContentType="organizationName"
        />
      )}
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
      <FormField
        label={fill(workProfile.optional, { field: whatsapp.title })}
        hint={whatsapp.registerHint}
        {...field("whatsappPhone")}
        autoComplete="tel"
        textContentType="telephoneNumber"
        keyboardType="phone-pad"
      />
      <PasswordField
        label={auth.password}
        hint={auth.passwordHint}
        {...field("password")}
        autoComplete="new-password"
        textContentType="newPassword"
      />
      <Checkbox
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
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { marginTop: spacing.xs },
  links: { flexDirection: "row", flexWrap: "wrap", columnGap: spacing.lg, marginBottom: -spacing.sm },
  other: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    columnGap: spacing.xs,
    marginTop: spacing.sm,
  },
});
