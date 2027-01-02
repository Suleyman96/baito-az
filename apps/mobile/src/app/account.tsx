import { updateMeBodySchema, type Me } from "@baito/contracts";
import { useState } from "react";

import { api } from "@/api";
import { useIsOnline } from "@/api/query-client";
import { useIsEmployer } from "@/auth/seeker-only";
import { useSession } from "@/auth/session";
import { useSideTexts } from "@/auth/side-texts";
import { FormField } from "@/components/form-field";
import { FormFooter } from "@/components/form-footer";
import { FormSection } from "@/components/form-section";
import { LoginPrompt } from "@/components/login-prompt";
import { LoadProblem } from "@/components/problem";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { useForm } from "@/forms/use-form";
import { useUnsavedChanges } from "@/forms/use-unsaved-changes";
import { useLanguage, useStrings } from "@/i18n";
import { AvatarField } from "@/me/avatar-field";
import { ContactPasswordField, useContactPassword } from "@/me/contact-password";
import { useKeepMe, useMe } from "@/me/queries";
import { SocialFields, socialKinds } from "@/me/social-fields";
import { linksBody, typedLinks } from "@/me/social-links";

/** The user's name, photo and contacts, and a job seeker's links */
export default function AccountScreen() {
  const { account, profile } = useStrings();
  const { guestText } = useSideTexts();
  const online = useIsOnline();
  const isUser = useSession().status === "user";
  const { data: me, error, isLoading, refetch } = useMe();
  return (
    <Screen back title={account.title}>
      {!isUser ? (
        <LoginPrompt icon="person" title={profile.guestTitle} text={guestText} />
      ) : me ? (
        <AccountForm me={me} />
      ) : (
        <LoadProblem error={error} loading={online && isLoading} onRetry={refetch} />
      )}
    </Screen>
  );
}

const fields = ["name", "email", "phone", ...socialKinds] as const;
type Values = Record<(typeof fields)[number], string>;

function toValues({ name, email, phone, socialLinks }: Me): Values {
  const { whatsapp: _elsewhere, ...links } = typedLinks(socialLinks);
  return { name, email: email ?? "", phone: phone ?? "", ...links };
}

function AccountForm({ me }: { me: Me }) {
  const { account: texts, auth, form: formTexts } = useStrings();
  const sideTexts = useSideTexts();
  const language = useLanguage();
  // An employer's links belong to their company's page, and are changed with it (company-details.tsx)
  const withLinks = !useIsEmployer();
  const keepMe = useKeepMe();
  const [initial] = useState(() => toValues(me));
  const [values, setValues] = useState(initial);
  const { leave, leaveSheet } = useUnsavedChanges(fields.some((name) => values[name] !== initial[name]));
  const contactPassword = useContactPassword(values, me);
  const form = useForm({
    schema: contactPassword.withPassword(updateMeBodySchema),
    submit: ({ name, email, phone, currentPassword, ...links }: Values & { currentPassword?: string }) =>
      contactPassword.watch(
        api("updateMe", {
          body: { name, email, phone, currentPassword, locale: language, ...(withLinks ? { socialLinks: linksBody(links) } : {}) },
        }),
      ),
    fields: [...fields, "currentPassword"],
  });

  const field = (name: keyof Values) => ({
    value: values[name],
    onChangeText: (value: string) => {
      setValues((current) => ({ ...current, [name]: value }));
      form.clearFieldError(name);
    },
    error: form.fieldError(name),
  });

  function save() {
    form.send({ ...values, currentPassword: contactPassword.currentPassword }, {
      onSuccess: (saved) => {
        void keepMe(saved);
        leave();
      },
    });
  }

  return (
    <>
      <AvatarField me={me} />
      <FormField
        label={auth.name}
        {...field("name")}
        autoComplete="name"
        textContentType="name"
        autoCapitalize="words"
      />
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
        hint={sideTexts.phone}
        {...field("phone")}
        autoComplete="tel"
        textContentType="telephoneNumber"
        keyboardType="phone-pad"
      />
      {contactPassword.asked && (
        <ContactPasswordField
          value={contactPassword.password}
          onChangeText={(password) => {
            contactPassword.setPassword(password);
            form.clearFieldError("currentPassword");
          }}
          error={form.fieldError("currentPassword")}
        />
      )}
      {withLinks && (
        <FormSection title={texts.social}>
          <Text variant="small" color="textSecondary">
            {texts.socialHint}
          </Text>
          <SocialFields field={field} />
        </FormSection>
      )}
      <FormFooter
        error={form.formError ?? (form.hasFieldErrors ? formTexts.fixFields : null)}
        submitLabel={formTexts.save}
        busy={form.pending}
        onSubmit={save}
      />
      {leaveSheet}
    </>
  );
}
