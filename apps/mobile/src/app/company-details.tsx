import { myCompanyBodySchema, type Me, type MyCompany } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useState } from "react";
import { StyleSheet } from "react-native";

import { useIsOnline } from "@/api/query-client";
import { EmployerOnly } from "@/auth/employer-only";
import { useSaveCompany, useMyCompany } from "@/company/queries";
import { FormField } from "@/components/form-field";
import { FormFooter } from "@/components/form-footer";
import { FormSection } from "@/components/form-section";
import { PinMap } from "@/components/pin-map";
import { LoadProblem } from "@/components/problem";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { useForm } from "@/forms/use-form";
import { useUnsavedChanges } from "@/forms/use-unsaved-changes";
import { fill, useStrings } from "@/i18n";
import type { Point } from "@/map/areas";
import { AvatarField } from "@/me/avatar-field";
import { useMe } from "@/me/queries";
import { linksBody, typedLinks } from "@/me/social-links";
import { SocialFields, socialKinds, type TypedLinks } from "@/me/social-fields";

/** The employer's own company */
export default function CompanyDetailsScreen() {
  const { company: texts } = useStrings();
  return (
    <EmployerOnly title={texts.title} icon="building" guestText={texts.guestText}>
      <CompanyDetails />
    </EmployerOnly>
  );
}

function CompanyDetails() {
  const { company: texts } = useStrings();
  const online = useIsOnline();
  const me = useMe({ reload: true });
  const company = useMyCompany();
  // Kept from here on: a later answer, or none, must not take away what the user is typing
  const [start, setStart] = useState<{ company: MyCompany; links: Me["socialLinks"] } | null>(null);
  const isNew = [me, company].every((query) => query.isFetchedAfterMount && !query.isRefetchError);
  if (!start && isNew && me.data && company.data) setStart({ company: company.data, links: me.data.socialLinks });

  return (
    <Screen back title={texts.title}>
      {start && me.data ? (
        <CompanyForm me={me.data} {...start} />
      ) : (
        <LoadProblem
          error={company.error ?? me.error}
          loading={online && (me.isFetching || company.isFetching)}
          onRetry={() => {
            void me.refetch();
            void company.refetch();
          }}
        />
      )}
    </Screen>
  );
}

const fields = ["companyName", "description", "phone", "address", ...socialKinds] as const;
type Values = Record<"companyName" | "description" | "phone" | "address", string> & TypedLinks;

const maxDescription = 1000;

function CompanyForm({ me, company, links }: { me: Me; company: MyCompany; links: Me["socialLinks"] }) {
  const { company: texts, employerAuth, workProfile, account, form: formTexts } = useStrings();
  const save = useSaveCompany();
  const [initial] = useState<Values>(() => {
    const { whatsapp: _elsewhere, ...typed } = typedLinks(links);
    return {
      companyName: company.companyName ?? "",
      description: company.description ?? "",
      phone: company.phone ?? "",
      address: company.address ?? "",
      ...typed,
    };
  });
  const [values, setValues] = useState(initial);
  const [position, setPosition] = useState<Point | null>(company.position);
  const changed = fields.some((name) => values[name] !== initial[name]) || position !== company.position;
  const { leave, leaveSheet } = useUnsavedChanges(changed);
  const form = useForm({ schema: myCompanyBodySchema, submit: save, fields: [...fields, "position"] });

  const field = (name: keyof Values) => ({
    value: values[name],
    onChangeText: (value: string) => {
      setValues((current) => ({ ...current, [name]: value }));
      form.clearFieldError(name);
    },
    error: form.fieldError(name),
  });

  function send() {
    const { companyName, description, phone, address, ...typed } = values;
    form.send(
      { companyName, description, phone, address, position, socialLinks: linksBody(typed) },
      { onSuccess: leave },
    );
  }

  return (
    <>
      <Text color="textSecondary" style={styles.intro}>
        {texts.intro}
      </Text>
      <AvatarField me={me} />
      <FormField
        label={fill(workProfile.optional, { field: employerAuth.companyName })}
        hint={employerAuth.companyHint}
        {...field("companyName")}
        autoCapitalize="words"
      />
      <FormField
        multiline
        label={texts.description}
        hint={texts.descriptionHint}
        {...field("description")}
        maxLength={maxDescription}
      />
      <FormField
        label={texts.phone}
        hint={texts.phoneHint}
        {...field("phone")}
        autoComplete="tel"
        textContentType="telephoneNumber"
        keyboardType="phone-pad"
      />
      <FormField
        label={texts.address}
        hint={texts.addressHint}
        {...field("address")}
        autoComplete="street-address"
        textContentType="fullStreetAddress"
        maxLength={200}
      />
      <FormSection title={texts.position}>
        <Text variant="small" color="textSecondary">
          {texts.positionHint}
        </Text>
        <PinMap
          removable
          value={position}
          start={null}
          onChange={(point) => {
            setPosition(point);
            form.clearFieldError("position");
          }}
          error={form.fieldError("position") && texts.positionInvalid}
        />
      </FormSection>
      <FormSection title={account.social}>
        <Text variant="small" color="textSecondary">
          {texts.socialHint}
        </Text>
        <SocialFields field={field} />
      </FormSection>
      <FormFooter
        error={form.formError ?? (form.hasFieldErrors ? formTexts.fixFields : null)}
        submitLabel={formTexts.save}
        busy={form.pending}
        onSubmit={send}
      />
      {leaveSheet}
    </>
  );
}

const styles = StyleSheet.create({
  intro: { marginTop: spacing.xs },
});
