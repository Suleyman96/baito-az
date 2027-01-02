import {
  AGE_RANGES,
  EMPLOYMENT_TYPES,
  EXPECTED_PAY_PERIODS,
  MAX_AVAILABLE_DAYS_AHEAD,
  MAX_EXTRA_PROFESSIONS,
  MAX_SKILLS,
  WEEKDAYS,
  WORKPLACES,
  workerProfileBodySchema,
  type Config,
  type Me,
} from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useState } from "react";
import { StyleSheet } from "react-native";

import { api } from "@/api";
import { useIsOnline } from "@/api/query-client";
import { SeekerOnly } from "@/auth/seeker-only";
import { useSession } from "@/auth/session";
import { BottomSheet } from "@/components/bottom-sheet";
import { Calendar } from "@/components/calendar";
import { Checkbox } from "@/components/checkbox";
import { ChipField } from "@/components/chip-field";
import { FormField } from "@/components/form-field";
import { FormFooter } from "@/components/form-footer";
import { FormSection } from "@/components/form-section";
import { LoginPrompt } from "@/components/login-prompt";
import { OptionList, type Option } from "@/components/option-list";
import { LoadProblem } from "@/components/problem";
import { Screen } from "@/components/screen";
import { SelectField } from "@/components/select-field";
import { Text } from "@/components/text";
import { useForm } from "@/forms/use-form";
import { useUnsavedChanges } from "@/forms/use-unsaved-changes";
import { fill, useLanguage, useStrings, type Language } from "@/i18n";
import { addDays, today } from "@/jobs/calendar";
import { formatDate } from "@/jobs/format-job";
import { toggle } from "@/jobs/job-filters";
import { useConfig, useDistrictName, useLocations } from "@/jobs/queries";
import { ContactPasswordField, useContactPassword } from "@/me/contact-password";
import { PhotosField } from "@/me/photos-field";
import { useKeepMe, useMe } from "@/me/queries";
import { useAddPhotos } from "@/me/use-add-photos";
import { toBody, toFormValues, type WorkProfileValues } from "@/me/work-profile-form";

/** What employers see of a job seeker: profession, skills, free days and so on */
export default function WorkProfileScreen() {
  return (
    <SeekerOnly>
      <WorkProfileContent />
    </SeekerOnly>
  );
}

function WorkProfileContent() {
  const { profile, workProfile: texts } = useStrings();
  const online = useIsOnline();
  const isUser = useSession().status === "user";
  const me = useMe({ reload: true });
  const config = useConfig();
  // Kept from here on: a later answer, or none, must not take away what the user is typing
  const [start, setStart] = useState<Me | null>(null);
  if (!start && me.data && me.isFetchedAfterMount && !me.isRefetchError) setStart(me.data);

  return (
    <Screen back title={profile.work}>
      {!isUser ? (
        <LoginPrompt icon="person" title={profile.guestTitle} text={texts.intro} />
      ) : start && config.data ? (
        <WorkProfileForm me={start} config={config.data} />
      ) : (
        <LoadProblem
          error={me.error ?? config.error}
          loading={online && (me.isFetching || config.isFetching)}
          onRetry={() => {
            void me.refetch();
            void config.refetch();
          }}
        />
      )}
    </Screen>
  );
}

const listOptions = (groups: Config["skillGroups"], language: Language): Option<string>[] =>
  groups.flatMap((group) =>
    group.items.map(({ slug, name }) => ({ value: slug, label: name[language], group: group.name[language] })),
  );

const namesOf = (slugs: string[], options: Option<string>[]) =>
  slugs.map((slug) => options.find(({ value }) => value === slug)?.label ?? slug).join(", ");

const fields = [
  "phone",
  "currentPassword",
  "primaryProfession",
  "additionalProfessions",
  "skills",
  "experienceYears",
  "workHistory",
  "certificates",
  "bio",
  "availableFrom",
  "district",
  "locationId",
  "maxCommuteKm",
  "workTypes",
  "expectedPay",
  "portfolioUploadIds",
];

function WorkProfileForm({ me, config }: { me: Me; config: Config }) {
  const strings = useStrings();
  const { workProfile: texts, format, form: formTexts, filters } = strings;
  const language = useLanguage();
  const districtName = useDistrictName();
  const keepMe = useKeepMe();
  const [initial] = useState(() => toFormValues(me, format.decimalSeparator));
  const [values, setValues] = useState(initial);
  const { leave, leaveSheet } = useUnsavedChanges(values !== initial);
  const contactPassword = useContactPassword(values, me);
  const form = useForm({
    schema: contactPassword.withPassword(workerProfileBodySchema),
    submit: (body: ReturnType<typeof toBody>) => contactPassword.watch(api("saveWorkerProfile", { body })),
    fields,
  });

  /** `field` is the request's name for what changed */
  function change(field: string, changed: Partial<WorkProfileValues>) {
    setValues((current) => ({ ...current, ...changed }));
    form.clearFieldError(field);
  }
  const photos = useAddPhotos((photo) => setValues((current) => ({ ...current, photos: [...current.photos, photo] })));

  const textField = (
    name: "phone" | "experience" | "workHistory" | "certificates" | "bio" | "commute" | "pay",
    field: string = name,
  ) => ({
    value: values[name],
    onChangeText: (value: string) => change(field, { [name]: value }),
    error: form.fieldError(field),
  });
  const optional = (field: string) => fill(texts.optional, { field });
  const professions = listOptions(config.professionGroups, language);
  const skills = listOptions(config.skillGroups, language);
  const districts = config.districts.map(({ slug }) => ({ value: slug, label: districtName(slug) }));

  function save() {
    form.send({ ...toBody(values, me), currentPassword: contactPassword.currentPassword }, {
      onSuccess: (saved) => {
        void keepMe(saved);
        leave();
      },
    });
  }

  return (
    <>
      <Text color="textSecondary" style={styles.intro}>
        {texts.intro}
      </Text>
      {/* Also when the number was changed elsewhere meanwhile: then this form would bring the old one back */}
      {(!me.phone || contactPassword.asked) && (
        <FormField
          label={strings.auth.phone}
          hint={strings.account.phoneHint}
          {...textField("phone")}
          autoComplete="tel"
          textContentType="telephoneNumber"
          keyboardType="phone-pad"
        />
      )}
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
      <FormSection title={texts.profession}>
        <SelectField
          label={texts.primaryProfession}
          value={values.primaryProfession ? namesOf([values.primaryProfession], professions) : ""}
          error={form.fieldError("primaryProfession")}
        >
          {(close) => (
            <OptionList
              options={professions}
              isSelected={(slug) => values.primaryProfession === slug}
              onPress={({ value }) => {
                change("primaryProfession", {
                  primaryProfession: value,
                  additionalProfessions: values.additionalProfessions.filter((slug) => slug !== value),
                });
                close();
              }}
              searchLabel={texts.professionSearch}
            />
          )}
        </SelectField>
        <SelectField
          multiple
          label={optional(texts.otherProfessions)}
          hint={fill(texts.upTo, { count: MAX_EXTRA_PROFESSIONS })}
          value={namesOf(values.additionalProfessions, professions)}
          error={form.fieldError("additionalProfessions")}
        >
          {() => (
            <OptionList
              multiple
              full={values.additionalProfessions.length >= MAX_EXTRA_PROFESSIONS}
              options={professions.filter(({ value }) => value !== values.primaryProfession)}
              isSelected={(slug) => values.additionalProfessions.includes(slug)}
              onPress={({ value }) =>
                change("additionalProfessions", { additionalProfessions: toggle(values.additionalProfessions, value) })
              }
              searchLabel={texts.professionSearch}
            />
          )}
        </SelectField>
        <SelectField
          multiple
          label={optional(texts.skills)}
          hint={fill(texts.upTo, { count: MAX_SKILLS })}
          value={namesOf(values.skills, skills)}
          error={form.fieldError("skills")}
        >
          {() => (
            <OptionList
              multiple
              full={values.skills.length >= MAX_SKILLS}
              options={skills}
              isSelected={(slug) => values.skills.includes(slug)}
              onPress={({ value }) => change("skills", { skills: toggle(values.skills, value) })}
              searchLabel={texts.skillSearch}
            />
          )}
        </SelectField>
        <FormField
          label={optional(texts.experience)}
          {...textField("experience", "experienceYears")}
          keyboardType="number-pad"
          maxLength={2}
        />
        <FormField
          multiline
          label={optional(texts.workHistory)}
          hint={texts.workHistoryHint}
          {...textField("workHistory")}
          maxLength={2000}
        />
        <FormField
          multiline
          label={optional(texts.certificates)}
          hint={texts.certificatesHint}
          {...textField("certificates")}
          maxLength={1000}
        />
      </FormSection>
      <FormSection title={texts.when}>
        <ChipField
          label={texts.days}
          options={WEEKDAYS.map((day, index) => ({
            value: day,
            label: format.weekdaysShort[(index + 1) % 7] ?? day,
            spokenLabel: format.weekdays[(index + 1) % 7],
          }))}
          isSelected={(day) => values.availableDays.includes(day)}
          onPress={(day) =>
            // Kept in the order of the week, however they were chosen
            change("availableDays", {
              availableDays: WEEKDAYS.filter((other) => toggle(values.availableDays, day).includes(other)),
            })
          }
        />
        <StartField
          value={values.availableFrom}
          error={form.fieldError("availableFrom")}
          onChange={(availableFrom) => change("availableFrom", { availableFrom })}
        />
      </FormSection>
      <FormSection title={texts.terms}>
        <ChipField
          label={texts.types}
          options={[...EMPLOYMENT_TYPES]
            .reverse()
            .map((type) => ({ value: type, label: strings.employmentType[type] }))}
          isSelected={(type) => values.workTypes.includes(type)}
          onPress={(type) => change("workTypes", { workTypes: toggle(values.workTypes, type) })}
          error={form.fieldError("workTypes")}
        />
        <FormField
          label={optional(texts.pay)}
          hint={texts.payHint}
          {...textField("pay", "expectedPay")}
          keyboardType="decimal-pad"
          maxLength={9}
        />
        {values.pay.trim() !== "" && (
          <ChipField
            label={filters.pay}
            options={EXPECTED_PAY_PERIODS.map((period) => ({ value: period, label: strings.payFilter[period] }))}
            isSelected={(period) => values.payPeriod === period}
            onPress={(payPeriod) => change("expectedPay", { payPeriod })}
          />
        )}
        <ChipField
          label={texts.workplace}
          options={WORKPLACES.map((workplace) => ({ value: workplace, label: texts.workplaces[workplace] }))}
          isSelected={(workplace) => values.workplace === workplace}
          onPress={(workplace) => change("workplace", { workplace })}
        />
      </FormSection>
      <FormSection title={texts.where}>
        <SelectField
          label={texts.home}
          value={values.district ? districtName(values.district) : ""}
          error={form.fieldError("district")}
        >
          {(close) => (
            <OptionList
              options={districts}
              isSelected={(slug) => values.district === slug}
              onPress={({ value }) => {
                if (value !== values.district) change("district", { district: value, place: null });
                close();
              }}
              searchLabel={filters.districtSearch}
            />
          )}
        </SelectField>
        {values.district && (
          <SelectField
            label={optional(filters.place)}
            value={values.place?.name ?? ""}
            error={form.fieldError("locationId")}
          >
            {(close) => (
              <PlaceOptions
                district={values.district}
                chosen={values.place?.id ?? null}
                onChoose={(place) => {
                  change("locationId", { place });
                  close();
                }}
              />
            )}
          </SelectField>
        )}
        <SelectField
          multiple
          label={optional(texts.preferredDistricts)}
          value={values.preferredDistricts.map(districtName).join(", ")}
        >
          {() => (
            <OptionList
              multiple
              options={districts}
              isSelected={(slug) => values.preferredDistricts.includes(slug)}
              onPress={({ value }) =>
                change("preferredDistricts", { preferredDistricts: toggle(values.preferredDistricts, value) })
              }
              searchLabel={filters.districtSearch}
            />
          )}
        </SelectField>
        <FormField
          label={optional(texts.commute)}
          {...textField("commute", "maxCommuteKm")}
          keyboardType="number-pad"
          maxLength={3}
        />
        <Checkbox
          label={texts.relocate}
          checked={values.willingToRelocate}
          onPress={() => change("willingToRelocate", { willingToRelocate: !values.willingToRelocate })}
        />
      </FormSection>
      <FormSection title={texts.about}>
        <FormField multiline label={optional(texts.bio)} {...textField("bio")} maxLength={500} />
        <ChipField
          label={texts.age}
          options={[
            { value: null, label: texts.ageHidden },
            ...AGE_RANGES.map((range) => ({ value: range, label: range })),
          ]}
          isSelected={(range) => values.ageRange === range}
          onPress={(ageRange) => change("ageRange", { ageRange })}
        />
      </FormSection>
      <FormSection title={texts.photos}>
        <PhotosField
          photos={values.photos}
          onRemove={({ id }) =>
            change("portfolioUploadIds", { photos: values.photos.filter((photo) => photo.id !== id) })
          }
          adding={photos}
          error={form.fieldError("portfolioUploadIds")}
        />
      </FormSection>
      <FormSection title={texts.visibility}>
        <Checkbox
          label={texts.visible}
          hint={texts.visibleHint}
          checked={values.visible}
          onPress={() => change("visible", { visible: !values.visible })}
        />
      </FormSection>
      <FormFooter
        error={form.formError ?? (form.hasFieldErrors ? formTexts.fixFields : null)}
        submitLabel={formTexts.save}
        busy={form.pending || photos.adding}
        onSubmit={save}
      />
      {leaveSheet}
    </>
  );
}

type StartFieldProps = { value: string | null; error?: string; onChange: (day: string | null) => void };

/** Now, or a day from the calendar */
function StartField({ value, error, onChange }: StartFieldProps) {
  const strings = useStrings();
  const { workProfile: texts, filters } = strings;
  const [choosing, setChoosing] = useState(false);
  const first = addDays(today(), 1);

  return (
    <>
      <ChipField
        label={texts.start}
        options={[
          { value: "now", label: texts.startNow },
          { value: "later", label: value ? formatDate(value, strings).long : texts.startOther },
        ]}
        isSelected={(choice) => (choice === "now") === (value === null)}
        onPress={(choice) => (choice === "now" ? onChange(null) : setChoosing(true))}
        error={error}
      />
      <BottomSheet visible={choosing} onClose={() => setChoosing(false)} title={texts.start} closeLabel={filters.close}>
        <Calendar
          value={value}
          first={first}
          last={addDays(today(), MAX_AVAILABLE_DAYS_AHEAD - 1)}
          onPick={(day) => {
            onChange(day);
            setChoosing(false);
          }}
        />
      </BottomSheet>
    </>
  );
}

type PlaceOptionsProps = {
  district: string | null;
  chosen: number | null;
  onChoose: (place: WorkProfileValues["place"]) => void;
};

function PlaceOptions({ district, chosen, onChoose }: PlaceOptionsProps) {
  const { filters, workProfile } = useStrings();
  const locations = useLocations(district);
  if (!locations.data) {
    return <LoadProblem error={locations.error} loading={locations.isLoading} onRetry={locations.refetch} />;
  }
  return (
    <OptionList
      options={[
        { value: null, label: workProfile.ageHidden },
        ...locations.data.items.map(({ id, name }) => ({ value: id, label: name })),
      ]}
      isSelected={(id) => chosen === id}
      onPress={({ value, label }) => onChoose(value === null ? null : { id: value, name: label })}
      searchLabel={filters.placeSearch}
    />
  );
}

const styles = StyleSheet.create({ intro: { marginTop: spacing.xs } });
