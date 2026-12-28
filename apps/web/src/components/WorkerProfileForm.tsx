"use client";

import { useState, type ReactNode } from "react";
import { AGE_RANGES } from "@/config/professions";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { MAX_JOB_IMAGES } from "@/lib/images";
import { t } from "@/lib/format";
import { saveWorkerProfile } from "@/lib/worker-profile-actions";
import { MAX_EXTRA_PROFESSIONS, MAX_SKILLS, NEGOTIABLE } from "@/lib/worker-profile";
import { NAME_CHARS, PHONE_CHARS } from "@/lib/validation-rules";
import { ContactPasswordField } from "./forms/ContactPasswordField";
import { useFormAction } from "./forms/useFormAction";
import { useLiveValidation } from "./forms/useLiveValidation";
import { ImagesField, type NewImage } from "./ImagesField";
import { LocationSelect } from "./LocationSelect";
import { OptionPicker } from "./OptionPicker";
import { SocialLinksFields } from "./SocialLinksFields";
import { buttonClass, cardClass, cardPadding, Field, FieldGroup, FieldNote, inputClass, noticeClass } from "./ui";

type PickerGroup = { label: string; items: { value: string; label: string }[] };
type District = { slug: string; label: string; kind: "city" | "rayon" };
type Place = { id: number; name: string };

const WORK_TYPES = ["ONE_DAY", "PART_TIME", "FULL_TIME"] as const;
const choice =
  "flex min-h-13 cursor-pointer items-center gap-2.5 rounded-control border border-line-strong px-3.5 py-2.5 text-label transition hover:border-accent has-checked:border-accent has-checked:bg-accent-tint has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={`${cardClass} ${cardPadding} space-y-5`}>
      <h2 className="text-title">{title}</h2>
      {children}
    </section>
  );
}

/**
 * Expected pay: amount + how it is counted, or "negotiable", which removes the amount field
 * (nothing is submitted for it, so the server stores no amount) and explains what that means.
 */
function ExpectedPayField({ dict, amount, period, error }: { dict: Dictionary; amount: string; period: string; error?: string }) {
  const p = dict.workerProfile;
  const [current, setCurrent] = useState(period);
  const negotiable = current === NEGOTIABLE;
  return (
    <div className="space-y-1.5">
      <label htmlFor={negotiable ? "expectedPayPeriod" : "expectedPay"} className="block text-label">
        {p.expectedPay}
      </label>
      <div className="grid grid-cols-2 gap-2">
        {!negotiable && (
          <input
            id="expectedPay"
            name="expectedPay"
            type="text"
            inputMode="decimal"
            maxLength={9}
            data-check="amount"
            data-error={p.errors.payInvalid}
            defaultValue={amount}
            aria-invalid={!!error}
            aria-describedby={error ? "expectedPayNote" : undefined}
            className={`${inputClass}`}
          />
        )}
        <select
          id="expectedPayPeriod"
          name="expectedPayPeriod"
          value={current}
          // On "input" already, see LocationSelect
          onInput={(e) => setCurrent(e.currentTarget.value)}
          onChange={(e) => setCurrent(e.target.value)}
          aria-label={dict.postJob.payType}
          aria-describedby={negotiable ? "expectedPayNote" : undefined}
          className={`${inputClass} min-w-0 whitespace-nowrap ${negotiable ? "col-span-2" : ""}`}
        >
          <option value="MONTH">{dict.postJob.payMonth}</option>
          <option value="DAY">{dict.postJob.payDay}</option>
          <option value="HOUR">{dict.postJob.payHour}</option>
          <option value={NEGOTIABLE}>{dict.workers.negotiable}</option>
        </select>
      </div>
      <FieldNote id="expectedPayNote" error={error} hint={negotiable ? p.payNegotiableNote : undefined} />
    </div>
  );
}

/** The job seeker's work profile. Values come back after a server error, so nothing typed is lost. */
export function WorkerProfileForm({
  lang,
  dict,
  initial,
  professions,
  skills,
  districts,
  places,
  portfolio,
  today,
}: {
  lang: Locale;
  dict: Dictionary;
  initial: Record<string, string | string[]>;
  professions: PickerGroup[];
  skills: PickerGroup[];
  districts: District[];
  /** Places of the saved district, so the village list shows at once */
  places?: Place[];
  portfolio: string[];
  today: string;
}) {
  const [state, action, pending, answers] = useFormAction(saveWorkerProfile);
  // Portfolio files live outside the <form> (which remounts after an error), as in the job form
  const [files, setFiles] = useState<NewImage[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  // After a successful save the chosen files are uploaded: clear them so a second save does not send them again
  // (state adjusted during render, React's documented pattern for reacting to a changed value)
  const [handled, setHandled] = useState(state);
  if (state !== handled) {
    setHandled(state);
    if (state?.saved) {
      setFiles([]);
      setRemoved([]);
    }
  }
  const p = dict.workerProfile;
  const v = state?.values ?? initial;
  const one = (k: string) => (Array.isArray(v[k]) ? (v[k] as string[])[0] : (v[k] as string | undefined)) ?? "";
  const many = (k: string) => (Array.isArray(v[k]) ? (v[k] as string[]) : v[k] ? [v[k] as string] : []);
  const live = useLiveValidation(state, dict.validation.required);
  const err = (field: string) => {
    const key = state?.errors[field];
    // The password's errors are those of the account form
    if (key && field === "currentPassword") return live.error(field, dict.auth.errors[key as keyof typeof dict.auth.errors]);
    const server = !key ? undefined : key in p.errors ? p.errors[key as keyof typeof p.errors] : t(dict.upload[key as keyof typeof dict.upload], { max: MAX_JOB_IMAGES });
    return live.error(field, server);
  };
  const limit = (max: number) => dict.validation.maxChars.replace("{max}", String(max));
  const hasErrors = !!state && Object.keys(state.errors).length > 0;
  const pickerTexts = { search: p.search, noMatch: p.noMatch, remove: dict.upload.removeImage };
  const checked = (k: string, fallback = false) => (k in v ? one(k) === "on" || one(k) === "true" : fallback);

  return (
    <form key={answers} action={action} className="space-y-4" {...live.formProps}>
      <input type="hidden" name="lang" value={lang} />

      <Section title={p.personal}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={p.name} error={err("name")} required>
            <input
              name="name"
              defaultValue={one("name")}
              autoComplete="name"
              required
              maxLength={80}
              data-check="name"
              data-allow={NAME_CHARS}
              data-required={p.errors.nameRequired}
              data-error={p.errors.nameInvalid}
              aria-invalid={!!err("name")}
              className={inputClass}
            />
          </Field>
          <Field label={p.phone} hint={p.phoneHint} error={err("phone")} required>
            <input
              name="phone"
              type="tel"
              inputMode="tel"
              defaultValue={one("phone")}
              autoComplete="tel"
              required
              maxLength={20}
              data-check="phone"
              data-allow={PHONE_CHARS}
              data-required={p.errors.phoneRequired}
              data-error={p.errors.phoneInvalid}
              aria-invalid={!!err("phone")}
              className={inputClass}
            />
          </Field>
          <Field label={p.ageRange}>
            <select name="ageRange" defaultValue={one("ageRange")} className={inputClass}>
              <option value="">{p.ageNone}</option>
              {AGE_RANGES.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <ContactPasswordField dict={dict} saved={{ phone: String(initial.phone) }} error={err("currentPassword")} />
        <Field label={p.bio} hint={limit(500)} error={err("bio")}>
          <textarea name="bio" rows={3} maxLength={500} defaultValue={one("bio")} placeholder={p.bioPlaceholder} className={inputClass} />
        </Field>
      </Section>

      <Section title={p.profession}>
        <FieldGroup label={p.primaryProfession} error={err("primaryProfession")} required>
          <OptionPicker name="primaryProfession" groups={professions} defaultValues={many("primaryProfession")} placeholder={p.choose} texts={pickerTexts} invalid={!!err("primaryProfession")} />
        </FieldGroup>
        <FieldGroup label={p.additionalProfessions} error={err("additionalProfessions")}>
          <OptionPicker name="additionalProfessions" multiple max={MAX_EXTRA_PROFESSIONS} groups={professions} defaultValues={many("additionalProfessions")} placeholder={p.choose} texts={pickerTexts} />
        </FieldGroup>
        <FieldGroup label={p.skills} error={err("skills")}>
          <OptionPicker name="skills" multiple max={MAX_SKILLS} groups={skills} defaultValues={many("skills")} placeholder={p.choose} texts={pickerTexts} />
        </FieldGroup>
        <div className="grid gap-4 sm:grid-cols-[200px_1fr]">
          <Field label={p.experienceYears} error={err("experienceYears")}>
            <input
              name="experienceYears"
              type="number"
              min={0}
              max={60}
              step={1}
              inputMode="numeric"
              defaultValue={one("experienceYears")}
              data-error={p.errors.numberInvalid}
              aria-invalid={!!err("experienceYears")}
              className={inputClass}
            />
          </Field>
        </div>
        <Field label={p.workHistory} hint={limit(2000)} error={err("workHistory")}>
          <textarea name="workHistory" rows={3} maxLength={2000} defaultValue={one("workHistory")} placeholder={p.workHistoryPlaceholder} className={inputClass} />
        </Field>
        <Field label={p.certificates} hint={limit(1000)} error={err("certificates")}>
          <textarea name="certificates" rows={2} maxLength={1000} defaultValue={one("certificates")} placeholder={p.certificatesPlaceholder} className={inputClass} />
        </Field>
      </Section>

      <Section title={p.location}>
        <FieldGroup label={`${p.district} / ${p.village}`} error={err("district") ?? err("locationId")} noteId="location-note">
          <div className="grid gap-2 sm:grid-cols-2">
            <LocationSelect
              districts={districts}
              district={one("district") || undefined}
              location={one("locationId") ? Number(one("locationId")) : undefined}
              places={one("district") && one("district") === initial.district ? places : undefined}
              labels={{ allDistricts: dict.postJob.chooseDistrict, allVillages: dict.postJob.chooseVillage, loading: dict.home.loading, loadFailed: dict.errorPage.placesFailed }}
              villageName="locationId"
              className={inputClass}
              invalid={!!err("locationId")}
              describedBy={(err("district") ?? err("locationId")) ? "location-note" : undefined}
            />
          </div>
        </FieldGroup>
        {/* A searchable list: there are 75 cities and districts */}
        <FieldGroup label={p.preferredDistricts}>
          <OptionPicker
            name="preferredDistricts"
            multiple
            groups={(["city", "rayon"] as const).map((kind) => ({
              label: p.districtGroups[kind],
              items: districts.filter((d) => d.kind === kind).map((d) => ({ value: d.slug, label: d.label })),
            }))}
            defaultValues={many("preferredDistricts")}
            placeholder={dict.postJob.chooseDistrict}
            texts={pickerTexts}
          />
        </FieldGroup>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={p.maxCommuteKm} error={err("maxCommuteKm")}>
            <input
              name="maxCommuteKm"
              type="number"
              min={0}
              max={300}
              step={1}
              inputMode="numeric"
              defaultValue={one("maxCommuteKm")}
              data-error={p.errors.numberInvalid}
              aria-invalid={!!err("maxCommuteKm")}
              className={inputClass}
            />
          </Field>
          <label className={`${choice} self-end`}>
            <input type="checkbox" name="willingToRelocate" defaultChecked={checked("willingToRelocate")} className="size-5 shrink-0 accent-accent" />
            {p.willingToRelocate}
          </label>
        </div>
      </Section>

      <Section title={p.preferences}>
        <FieldGroup label={p.workTypes} error={err("workTypes")}>
          <div className="flex flex-wrap gap-2">
            {WORK_TYPES.map((type) => (
              <label key={type} className={`${choice}`}>
                <input type="checkbox" name="workTypes" value={type} defaultChecked={many("workTypes").includes(type)} className="size-5 shrink-0 accent-accent" />
                {dict.jobType[type]}
              </label>
            ))}
          </div>
        </FieldGroup>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={p.availableFrom} error={err("availableFrom")}>
            <input name="availableFrom" type="date" max={yearAhead(today)} defaultValue={one("availableFrom")} data-error={p.errors.dateInvalid} aria-invalid={!!err("availableFrom")} className={inputClass} />
          </Field>
          <FieldGroup label={p.availability}>
            <div className="flex flex-wrap gap-2">
              <label className={`${choice} flex-auto whitespace-nowrap`}>
                <input type="checkbox" name="availableWeekdays" defaultChecked={checked("availableWeekdays", true)} className="size-5 shrink-0 accent-accent" />
                {p.weekdays}
              </label>
              <label className={`${choice} flex-auto whitespace-nowrap`}>
                <input type="checkbox" name="availableWeekends" defaultChecked={checked("availableWeekends")} className="size-5 shrink-0 accent-accent" />
                {p.weekends}
              </label>
            </div>
          </FieldGroup>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <ExpectedPayField dict={dict} amount={one("expectedPay")} period={one("expectedPayPeriod") || "MONTH"} error={err("expectedPay")} />
          <FieldGroup label={p.workplace}>
            <div className="flex flex-wrap gap-2">
              {(["ONSITE", "REMOTE", "ANY"] as const).map((w) => (
                <label key={w} className={`${choice} flex-auto justify-center whitespace-nowrap`}>
                  <input type="radio" name="workplace" value={w} defaultChecked={(one("workplace") || "ONSITE") === w} className="sr-only" />
                  {p.workplaceOptions[w]}
                </label>
              ))}
            </div>
          </FieldGroup>
        </div>
      </Section>

      <Section title={p.portfolio}>
        <ImagesField
          purpose="PORTFOLIO"
          existing={portfolio}
          files={files}
          setFiles={setFiles}
          removed={removed}
          setRemoved={setRemoved}
          error={err("images")}
          texts={{ ...dict.upload, imagesTitle: p.portfolio, imagesHint: p.portfolioHint }}
        />
      </Section>

      <Section title={dict.social.title}>
        <SocialLinksFields lang={lang} dict={dict} values={{ instagram: one("instagram"), facebook: one("facebook"), tiktok: one("tiktok"), whatsapp: one("whatsapp"), telegram: one("telegram") }} errors={state?.errors} />
      </Section>

      <Section title={p.visibility}>
        <label className={`${choice} text-base`}>
          <input type="checkbox" name="visible" defaultChecked={checked("visible")} className="size-5 accent-accent" />
          {p.visible}
        </label>
        <p className="text-small text-muted">{p.visibleHint}</p>
      </Section>

      <div className="space-y-2">
        <button type="submit" disabled={pending} className={`${buttonClass.primary} w-full sm:w-auto`}>
          {pending ? dict.upload.uploading : p.save}
        </button>
        {hasErrors && (
          <p role="alert" className={noticeClass.error}>
            {p.formHasErrors}
          </p>
        )}
        {state?.saved && (
          <p role="status" className={noticeClass.success}>
            ✓ {p.saved}
          </p>
        )}
      </div>
    </form>
  );
}

/** The latest "available from" date: a year after today (YYYY-MM-DD), as on the server */
const yearAhead = (today: string) => new Date(Date.parse(`${today}T00:00:00Z`) + 365 * 24 * 3600e3).toISOString().slice(0, 10);
