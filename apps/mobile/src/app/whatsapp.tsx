import { normalizeWhatsApp, whatsappBodySchema, type BodyOf, type FieldErrorKey, type Me } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { api } from "@/api";
import { ApiError } from "@/api/errors";
import { useIsOnline } from "@/api/query-client";
import { useSession } from "@/auth/session";
import { useSideTexts } from "@/auth/side-texts";
import { Button } from "@/components/button";
import { Checkbox } from "@/components/checkbox";
import { FormField } from "@/components/form-field";
import { FormFooter } from "@/components/form-footer";
import { LoginPrompt } from "@/components/login-prompt";
import { LoadProblem } from "@/components/problem";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { useForm } from "@/forms/use-form";
import { useUnsavedChanges } from "@/forms/use-unsaved-changes";
import { fill, useStrings } from "@/i18n";
import { useConfig } from "@/jobs/queries";
import { ContactPasswordField } from "@/me/contact-password";
import { useKeepMe, useMe } from "@/me/queries";

/** The number that gets the codes, and whether others see it */
export default function WhatsAppScreen() {
  const { whatsapp: texts, profile } = useStrings();
  const { guestText } = useSideTexts();
  const online = useIsOnline();
  const isUser = useSession().status === "user";
  const { data: me, error, isLoading, refetch } = useMe();
  return (
    <Screen back title={texts.title}>
      {!isUser ? (
        <LoginPrompt icon="person" title={profile.guestTitle} text={guestText} />
      ) : me ? (
        <NumberForm me={me} />
      ) : (
        <LoadProblem error={error} loading={online && isLoading} onRetry={refetch} />
      )}
    </Screen>
  );
}

const plain = (number: string) => normalizeWhatsApp(number) ?? number.trim();

function NumberForm({ me }: { me: Me }) {
  const { whatsapp: texts, phoneCode, form: formTexts } = useStrings();
  const router = useRouter();
  const keepMe = useKeepMe();
  const canConfirm = Boolean(useConfig().data?.whatsapp);
  const { codeNumber, whatsappPhone, phone } = me;
  const [initial] = useState({ number: whatsappPhone ?? "", shown: me.socialLinks.whatsapp !== null });
  const [number, setNumber] = useState(initial.number);
  const [shown, setShown] = useState(initial.shown);
  const [password, setPassword] = useState("");
  const [serverAsked, setServerAsked] = useState(false);
  const { leave, leaveSheet } = useUnsavedChanges(number !== initial.number || shown !== initial.shown);

  // Empty means the contact number, and writing that one again changes nothing either
  const typed = plain(number) === phone ? "" : plain(number);
  const passwordAsked = serverAsked || typed !== (whatsappPhone ?? "");
  const form = useForm({
    schema: passwordAsked
      ? whatsappBodySchema.refine((body) => !!body.currentPassword, {
          path: ["currentPassword"],
          message: "currentPasswordRequired" satisfies FieldErrorKey,
        })
      : whatsappBodySchema,
    submit: async (body: BodyOf<"setWhatsapp">) => {
      try {
        return await api("setWhatsapp", { body });
      } catch (error) {
        // The number was changed on the website meanwhile
        if (error instanceof ApiError && error.fields.currentPassword) setServerAsked(true);
        throw error;
      }
    },
    fields: ["number", "currentPassword"],
  });

  function save() {
    form.send(
      // The contact number is shown only when it is sent
      { number: number.trim() || (shown ? phone : null), shown, currentPassword: passwordAsked ? password : undefined },
      {
        onSuccess: (saved) => {
          void keepMe(saved);
          leave();
        },
      },
    );
  }

  return (
    <>
      <Text color="textSecondary" style={styles.intro}>
        {texts.hint}
      </Text>
      {codeNumber && (
        <View style={styles.state}>
          <Text weight="600">
            {fill(codeNumber.confirmed ? phoneCode.confirmed : phoneCode.notConfirmed, { phone: codeNumber.number })}
          </Text>
          {!codeNumber.confirmed && canConfirm && (
            <Button variant="quiet" label={phoneCode.confirm} onPress={() => router.push("/confirm-phone")} />
          )}
        </View>
      )}
      <FormField
        label={texts.number}
        hint={texts.numberHint}
        value={number}
        onChangeText={(value) => {
          setNumber(value);
          form.clearFieldError("number");
        }}
        error={form.fieldError("number")}
        autoComplete="tel"
        textContentType="telephoneNumber"
        keyboardType="phone-pad"
      />
      {passwordAsked && (
        <ContactPasswordField
          value={password}
          onChangeText={(value) => {
            setPassword(value);
            form.clearFieldError("currentPassword");
          }}
          error={form.fieldError("currentPassword")}
        />
      )}
      <Checkbox label={texts.shown} hint={texts.shownHint} checked={shown} onPress={() => setShown(!shown)} />
      <FormFooter error={form.formError} submitLabel={formTexts.save} busy={form.pending} onSubmit={save} />
      {leaveSheet}
    </>
  );
}

const styles = StyleSheet.create({
  intro: { marginTop: spacing.xs },
  state: { gap: spacing.sm, marginTop: spacing.md },
});
