import { CONTACT_METHODS, EMPLOYMENT_TYPES, MAX_JOB_IMAGES, type MyCompany } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useState } from "react";
import { StyleSheet } from "react-native";

import type { OwnJob, OwnJobDetail } from "@/api/responses";
import { ChoiceField } from "@/components/choice-field";
import { FormField } from "@/components/form-field";
import { FormFooter } from "@/components/form-footer";
import { FormSection } from "@/components/form-section";
import { OptionList } from "@/components/option-list";
import { SelectField } from "@/components/select-field";
import { Text } from "@/components/text";
import { useForm } from "@/forms/use-form";
import { useUnsavedChanges } from "@/forms/use-unsaved-changes";
import { fill, useStrings } from "@/i18n";
import { categoryLook, categorySlugs } from "@/jobs/categories";
import { PhotosField } from "@/me/photos-field";
import { useAddPhotos } from "@/me/use-add-photos";

import { jobRules, needsReview, toJobBody, toJobFormValues, type JobFormValues } from "./form-values";
import { FoundSheet } from "./found-sheet";
import { JobPreview } from "./job-preview";
import { PayFields } from "./pay-fields";
import { PlaceFields } from "./place-fields";
import type { SendJob } from "./send-job";
import { WhenFields } from "./when-fields";

/** The request's names of the fields that show their own problems */
const fields = [
  "title",
  "category",
  "workDate",
  "startTime",
  "durationHours",
  "workersNeeded",
  "payMin",
  "payMax",
  "locationId",
  "workplace",
  "description",
  "requirements",
  "imageUploadIds",
  "contactPhone",
];

/** What each part of the form gets */
export type JobFieldsProps = {
  values: JobFormValues;
  /** `field` is the request's name for what changed */
  change: (field: string, changed: Partial<JobFormValues>) => void;
  errorOf: (field: string) => string | undefined;
};

type JobFormProps = {
  job: OwnJobDetail | null;
  copy: boolean;
  company: MyCompany;
  accountPhone: string | null;
  sender: SendJob;
  onSaved: (job: OwnJob) => void;
};

/** The whole form of a job, as on the website */
export function JobForm({ job, copy, company, accountPhone, sender, onSaved }: JobFormProps) {
  const strings = useStrings();
  const { ownJobs, format } = strings;
  const { form: texts } = ownJobs;
  const [initial] = useState(() => toJobFormValues({ job, copy, company, accountPhone, decimalSeparator: format.decimalSeparator }));
  const [values, setValues] = useState(initial);
  const [found, setFound] = useState<OwnJob | null>(null);
  const { leaveSheet } = useUnsavedChanges(values !== initial);
  const form = useForm({ schema: jobRules, submit: sender.send, fields });
  const photos = useAddPhotos((photo) => setValues((current) => ({ ...current, photos: [...current.photos, photo] })), "JOB_IMAGE");

  function change(field: string, changed: Partial<JobFormValues>) {
    setValues((current) => ({ ...current, ...changed }));
    form.clearFieldError(field);
  }
  const part: JobFieldsProps = { values, change, errorOf: form.fieldError };

  const edited = copy ? null : job;
  const body = toJobBody(values);
  const staysListed = edited?.status === "ACTIVE" && !needsReview(edited.form, body);

  function save() {
    form.send(body, { onSuccess: (result) => (result.kind === "found" ? setFound(result.job) : onSaved(result.job)) });
  }

  return (
    <>
      <Text color="textSecondary" style={styles.intro}>
        {edited ? texts.editNote : job ? `${texts.copyNote} ${texts.reviewNote}` : texts.reviewNote}
      </Text>
      {edited?.status === "REJECTED" && (
        <Text style={styles.intro}>
          {edited.rejectReason ? fill(ownJobs.reason, { reason: edited.rejectReason }) : ownJobs.rejected}
        </Text>
      )}
      <ChoiceField
        label={texts.type}
        options={[...EMPLOYMENT_TYPES].reverse().map((type) => ({ value: type, label: strings.employmentType[type] }))}
        value={values.employmentType}
        onChange={(employmentType) => change("employmentType", { employmentType })}
        hint={texts.typeHint[values.employmentType]}
      />
      <FormField
        label={texts.jobTitle}
        placeholder={texts.jobTitlePlaceholder}
        value={values.title}
        onChangeText={(title) => change("title", { title })}
        error={form.fieldError("title")}
        maxLength={100}
      />
      <SelectField label={texts.category} value={values.category ? strings.category[categoryLook(values.category)] : ""} error={form.fieldError("category")}>
        {(close) => (
          <OptionList
            options={categorySlugs.map((slug) => ({ value: slug, label: strings.category[categoryLook(slug)] }))}
            isSelected={(slug) => values.category === slug}
            onPress={({ value }) => {
              change("category", { category: value });
              close();
            }}
          />
        )}
      </SelectField>
      <WhenFields {...part} />
      <PayFields {...part} />
      <PlaceFields {...part} company={company} />
      <FormSection title={texts.about}>
        <FormField
          multiline
          label={texts.description}
          placeholder={texts.descriptionPlaceholder}
          value={values.description}
          onChangeText={(description) => change("description", { description })}
          error={form.fieldError("description")}
          maxLength={3000}
        />
        <FormField
          multiline
          label={texts.requirements}
          hint={texts.requirementsHint}
          value={values.requirements}
          onChangeText={(requirements) => change("requirements", { requirements })}
          error={form.fieldError("requirements")}
          maxLength={2000}
        />
      </FormSection>
      <FormSection title={texts.photos}>
        <PhotosField
          photos={values.photos}
          onRemove={({ id }) => change("imageUploadIds", { photos: values.photos.filter((photo) => photo.id !== id) })}
          adding={photos}
          error={form.fieldError("imageUploadIds")}
          most={MAX_JOB_IMAGES}
          texts={texts}
        />
      </FormSection>
      <FormSection title={texts.contact}>
        <ChoiceField
          label={texts.contactMethod}
          options={CONTACT_METHODS.map((method) => ({ value: method, label: texts.contactMethods[method] }))}
          value={values.contactMethod}
          onChange={(contactMethod) => change("contactPhone", { contactMethod })}
          hint={texts.contactHints[values.contactMethod]}
        />
        {values.contactMethod !== "SITE_ONLY" && (
          <FormField
            label={texts.phone}
            hint={texts.phoneHint}
            value={values.contactPhone}
            onChangeText={(contactPhone) => change("contactPhone", { contactPhone })}
            error={form.fieldError("contactPhone")}
            autoComplete="tel"
            textContentType="telephoneNumber"
            keyboardType="phone-pad"
          />
        )}
      </FormSection>
      <JobPreview values={values} body={body} />
      {edited?.status === "ACTIVE" && values !== initial && (
        <Text weight="600" accessibilityLiveRegion="polite" style={styles.consequence}>
          {staysListed ? texts.staysListed : texts.goesToReview}
        </Text>
      )}
      <FormFooter
        error={[form.formError ?? (form.hasFieldErrors ? texts.fixFields : null), sender.lost && ownJobs.lost].filter(Boolean).join("\n\n") || null}
        submitLabel={staysListed ? texts.save : edited ? texts.saveAndSend : texts.submit}
        busy={form.pending || photos.adding}
        onSubmit={save}
      />
      <FoundSheet
        job={found}
        onKeep={onSaved}
        onSendAgain={() => {
          setFound(null);
          sender.forgetLost();
          save();
        }}
        onClose={() => setFound(null)}
      />
      {leaveSheet}
    </>
  );
}

const styles = StyleSheet.create({
  intro: { marginTop: spacing.xs },
  consequence: { marginTop: spacing.lg },
});
