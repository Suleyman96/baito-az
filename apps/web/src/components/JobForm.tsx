"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CONTACT_METHODS } from "@baito/contracts";
import { buttonClass, choiceClass, Field, FieldGroup, inputClass, noticeClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import type { JobFormState } from "@/lib/job-actions";
import { MAX_JOB_IMAGES } from "@/lib/images";
import { t as fill } from "@/lib/format";
import { MAX_JOB_REQUIREMENTS, PHONE_CHARS } from "@/lib/validation-rules";
import { useFormAction } from "./forms/useFormAction";
import { useLiveValidation } from "./forms/useLiveValidation";
import { ImagesField, type NewImage } from "./ImagesField";
import { CategoryIcon, categoryTint } from "./CategoryIcon";
import { JobPreview, readPreview, type Preview } from "./JobPreview";
import type { Place } from "./LocationSelect";
import { PlaceFields, type District } from "./PlaceFields";

type Category = { id: number; slug: string; label: string };

// One-day jobs first: they are the site's main offer
const TYPES = ["ONE_DAY", "PART_TIME", "FULL_TIME"] as const;
// Radio ids used by the CSS rules below. No underscores: Tailwind reads "_" in arbitrary selectors as a space
const typeId = (type: (typeof TYPES)[number]) => `type-${type.toLowerCase().replace("_", "-")}`;
const contactId = (method: (typeof CONTACT_METHODS)[number]) => `contact-${method.toLowerCase().replace("_", "-")}`;

function Section({ title, className = "", children }: { title: string; className?: string; children: ReactNode }) {
  return (
    <section className={`space-y-5 border-t border-line pt-6 ${className}`}>
      <h2 className="text-title lg:text-heading">{title}</h2>
      {children}
    </section>
  );
}

export function JobForm({
  lang,
  dict,
  categories,
  districts,
  places,
  defaultPhone,
  today,
  employer,
  action: submit,
  initial,
  submitLabel,
  existingImages = [],
}: {
  lang: Locale;
  dict: Dictionary;
  categories: Category[];
  districts: District[];
  /** Places of the initial district (`initial.district`), so the village list shows at once */
  places?: Place[];
  defaultPhone?: string;
  /** Today's date in Baku, YYYY-MM-DD, for the date picker's minimum */
  today: string;
  /** hasPoint: the company has its own point on the map */
  employer: { name: string; privatePerson: boolean; hasPoint: boolean };
  /** Server action: creates a job, or updates one when bound to its id */
  action: (prev: JobFormState, formData: FormData) => Promise<JobFormState>;
  /** Form values of an existing job (edit) or the job being copied (duplicate) */
  initial?: Record<string, string>;
  submitLabel?: string;
  /** Ids of images the job already has (edit) */
  existingImages?: string[];
}) {
  const [state, action, pending] = useFormAction(submit);
  const t = dict.postJob;
  const v = state?.values ?? initial ?? {};
  const live = useLiveValidation(state, dict.validation.required);
  const serverError = (field: string) => {
    const key = state?.errors[field];
    if (!key) return undefined;
    // Image errors are shared with profile photos, so their texts live in dict.upload
    return key in t.errors ? t.errors[key as keyof typeof t.errors] : fill(dict.upload[key as keyof typeof dict.upload], { max: MAX_JOB_IMAGES });
  };
  const err = (field: string) => live.error(field, serverError(field));
  const limit = (max: number) => dict.validation.maxChars.replace("{max}", String(max));
  // Pay fields: amounts with up to 2 decimals ("3,50"), with the decimal keyboard on phones
  const amount = { type: "text", inputMode: "decimal", "data-check": "amount", "data-error": t.errors.salaryInvalid, maxLength: 9 } as const;
  // Chosen images live here, outside the <form> below (which remounts after a server error), so they survive it
  const [files, setFiles] = useState<NewImage[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  // The end date cannot be before the work date, so the date picker starts there (checked on the server too)
  const [workDate, setWorkDate] = useState<string>();
  const form = useRef<HTMLFormElement>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  // After the fields that depend on the changed one (the villages of a district) have followed
  const updatePreview = () => void requestAnimationFrame(() => form.current && setPreview(readPreview(form.current, categories, dict)));
  // Also what was typed before the page's scripts had started
  useEffect(updatePreview, [state, categories, dict]);
  const type = TYPES.find((x) => x === v.employmentType) ?? "FULL_TIME";
  const hasErrors = !!state && Object.keys(state.errors).length > 0;
  const payLabel = { MONTH: t.payMonth, DAY: t.payDay, HOUR: t.payHour, JOB: t.payJob };

  return (
    // "group" lets the one-day / monthly sections react to the job type radio with CSS only, so it also works without JavaScript
    // key: React resets uncontrolled fields after an action; remounting with the returned values keeps them
    <form
      ref={form}
      key={JSON.stringify(v)}
      action={action}
      className="group grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-14"
      {...live.formProps}
      onInput={(e) => {
        live.formProps.onInput(e);
        updatePreview();
      }}
    >
      <div className="min-w-0 space-y-7">
      <input type="hidden" name="lang" value={lang} />

      <FieldGroup label={t.typeQuestion}>
        <div className="grid gap-2.5 sm:grid-cols-3">
          {TYPES.map((x) => (
            <label key={x} className={choiceClass}>
              <input type="radio" name="employmentType" value={x} id={typeId(x)} defaultChecked={type === x} className="sr-only" />
              <span className="text-label">{dict.jobType[x]}</span>
              <span className="text-small opacity-80">{t.typeHint[x]}</span>
            </label>
          ))}
        </div>
      </FieldGroup>

      <Field label={t.titleLabel} error={err("title")} required>
        <input
          name="title"
          defaultValue={v.title}
          placeholder={t.titlePlaceholder}
          required
          minLength={3}
          maxLength={100}
          data-check="jobTitle"
          data-error={t.errors.titleRequired}
          aria-invalid={!!err("title")}
          className={inputClass}
        />
      </Field>
      <FieldGroup label={t.category} error={err("categoryId")} required>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {categories.map((c) => (
            <label
              key={c.id}
              style={{ backgroundColor: categoryTint(c.slug).backgroundColor }}
              className="relative flex min-h-20 cursor-pointer flex-col justify-between gap-2 rounded-tile p-3 text-small font-bold leading-tight transition hover:brightness-95 has-checked:ring-3 has-checked:ring-foreground has-checked:ring-inset has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent dark:hover:brightness-125"
            >
              <input type="radio" name="categoryId" value={c.id} defaultChecked={v.categoryId === String(c.id)} required data-required={t.errors.categoryRequired} className="sr-only" />
              <CategoryIcon slug={c.slug} className="size-6" />
              <span className="min-w-0 break-words">{c.label}</span>
            </label>
          ))}
        </div>
      </FieldGroup>

      {/* One-day job: date, time, duration, workers */}
      <Section title={t.whenTitle} className="hidden group-has-[#type-one-day:checked]:block">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={t.workDate} error={err("workDate")} required>
            <input
              type="date"
              name="workDate"
              min={today}
              defaultValue={v.workDate}
              onChange={(e) => setWorkDate(e.target.value)}
              required
              data-required={t.errors.dateRequired}
              data-error={t.errors.dateInPast}
              aria-invalid={!!err("workDate")}
              className={inputClass}
            />
          </Field>
          <Field label={t.startTime} error={err("startTime")} required>
            <input type="time" name="startTime" defaultValue={v.startTime} required data-required={t.errors.dateRequired} aria-invalid={!!err("startTime")} className={inputClass} />
          </Field>
          <Field label={t.durationHours} error={err("durationHours")} required>
            <input
              type="number"
              name="durationHours"
              min={1}
              max={24}
              step={1}
              inputMode="numeric"
              defaultValue={v.durationHours}
              required
              data-error={t.errors.durationInvalid}
              aria-invalid={!!err("durationHours")}
              className={inputClass}
            />
          </Field>
          <Field label={t.workersNeeded} error={err("workersNeeded")}>
            <input
              type="number"
              name="workersNeeded"
              min={1}
              max={100}
              step={1}
              inputMode="numeric"
              defaultValue={v.workersNeeded || "1"}
              data-error={t.errors.workersInvalid}
              aria-invalid={!!err("workersNeeded")}
              className={inputClass}
            />
          </Field>
        </div>
        {/* Optional: when the listing ends; the rule for an empty field is shown before posting */}
        <Field label={t.endDate} hint={t.endDateNote} error={err("endDate")}>
          <input
            type="date"
            name="endDate"
            min={workDate || v.workDate || today}
            defaultValue={v.endDate}
            data-error={t.errors.endDateBeforeWork}
            aria-invalid={!!err("endDate")}
            className={inputClass}
          />
        </Field>
      </Section>

      <Section title={t.payTitle} className="hidden group-has-[#type-one-day:checked]:block">
        <div className="grid gap-5 sm:grid-cols-2">
          <FieldGroup label={t.payType}>
            <div className="grid grid-cols-3 gap-2">
              {(["JOB", "DAY", "HOUR"] as const).map((p) => (
                <label key={p} className={`${choiceClass} items-center text-center text-label`}>
                  <input type="radio" name="payPeriod" value={p} defaultChecked={(v.payPeriod || "JOB") === p} className="sr-only" />
                  {payLabel[p]}
                </label>
              ))}
            </div>
          </FieldGroup>
          <Field label={t.payAmount} hint={t.salaryHint} error={err("payAmount")}>
            <input name="payAmount" {...amount} defaultValue={v.payAmount} aria-invalid={!!err("payAmount")} className={inputClass} />
          </Field>
        </div>
      </Section>

      {/* Full-time / part-time: a salary range */}
      <Section title={t.payTitle} className="group-has-[#type-one-day:checked]:hidden">
          <FieldGroup label={t.payType}>
            <div className="grid grid-cols-3 gap-2">
              {(["MONTH", "DAY", "HOUR"] as const).map((p) => (
                <label key={p} className={`${choiceClass} items-center text-center text-label`}>
                  <input type="radio" name="salaryPeriod" value={p} defaultChecked={(v.salaryPeriod || "MONTH") === p} className="sr-only" />
                  {payLabel[p]}
                </label>
              ))}
            </div>
          </FieldGroup>
        <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t.salaryMin} hint={t.salaryHint} error={err("salaryMin")}>
          <input name="salaryMin" {...amount} defaultValue={v.salaryMin} aria-invalid={!!err("salaryMin")} className={inputClass} />
        </Field>
        <Field label={t.salaryMax} error={err("salaryMax")}>
          <input name="salaryMax" {...amount} defaultValue={v.salaryMax} aria-invalid={!!err("salaryMax")} className={inputClass} />
        </Field>
        </div>
      </Section>

      <Section title={dict.job.place}>
        <PlaceFields dict={dict} districts={districts} places={v.district && v.district === initial?.district ? places : undefined} values={v} employer={employer} error={err} />
      </Section>

      <Section title={dict.job.description}>
      <Field label={t.description} hint={limit(3000)} error={err("description")} required>
        <textarea
          name="description"
          rows={6}
          defaultValue={v.description}
          placeholder={t.descriptionPlaceholder}
          required
          minLength={10}
          maxLength={3000}
          data-error={t.errors.descriptionRequired}
          aria-invalid={!!err("description")}
          className={inputClass}
        />
      </Field>
      <Field label={t.requirements} hint={`${t.requirementsHint} ${limit(MAX_JOB_REQUIREMENTS)}`} error={err("requirements")}>
        <textarea
          name="requirements"
          rows={4}
          defaultValue={v.requirements}
          placeholder={t.requirementsPlaceholder}
          maxLength={MAX_JOB_REQUIREMENTS}
          data-error={t.errors.requirementsLong}
          aria-invalid={!!err("requirements")}
          className={inputClass}
        />
      </Field>
      <ImagesField
        purpose="JOB_IMAGE"
        existing={existingImages}
        files={files}
        setFiles={setFiles}
        removed={removed}
        setRemoved={setRemoved}
        error={err("images")}
        texts={dict.upload}
      />
      </Section>

      <Section title={dict.applications.contacts}>
      <FieldGroup label={t.contactMethod}>
        <div className="grid gap-2.5 sm:grid-cols-3">
          {CONTACT_METHODS.map((x) => (
            <label key={x} className={choiceClass}>
              <input type="radio" name="contactMethod" value={x} id={contactId(x)} defaultChecked={(v.contactMethod || "PHONE") === x} className="sr-only" />
              <span className="text-label">{t.contactMethods[x]}</span>
              <span className="text-small opacity-80">{t.contactMethodHints[x]}</span>
            </label>
          ))}
        </div>
      </FieldGroup>
      {/* Hidden with CSS only, so also before the scripts have started; the server ignores a number sent all the same */}
      <div className="group-has-[#contact-site-only:checked]:hidden">
      <Field label={t.contactPhone} hint={`${t.contactPhoneHint} ${dict.auth.phoneHint}`} error={err("contactPhone")} required>
        <input
          type="tel"
          name="contactPhone"
          inputMode="tel"
          autoComplete="tel"
          defaultValue={v.contactPhone ?? defaultPhone}
          required
          maxLength={20}
          data-check="phone"
          data-allow={PHONE_CHARS}
          data-error={t.errors.phoneInvalid}
          aria-invalid={!!err("contactPhone")}
          className={inputClass}
        />
      </Field>
      </div>
      </Section>

      {/* Full-time / part-time: listed for one month, which the employer cannot change */}
      <p className={`${noticeClass.info} group-has-[#type-one-day:checked]:hidden`}>{t.monthlyNote}</p>

      </div>

      <aside aria-label={dict.postJob.previewTitle} className="h-fit space-y-5 border-t border-line pt-6 lg:sticky lg:top-24 lg:border-0 lg:pt-0">
        {preview && <JobPreview job={preview} employer={employer.name} lang={lang} dict={dict} />}
      <div className="space-y-3">
        <button type="submit" disabled={pending} className={`${buttonClass.primary} w-full`}>
          {submitLabel ?? t.submit}
        </button>
        {hasErrors ? (
          <p role="alert" className={noticeClass.error}>
            {t.formHasErrors}
          </p>
        ) : (
          <p className="text-small text-muted">{t.moderationNote}</p>
        )}
      </div>
      </aside>
    </form>
  );
}
