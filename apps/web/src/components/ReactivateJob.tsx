"use client";

import { buttonClass, Field, inputClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { reactivateJob } from "@/lib/job-actions";
import { useFormAction } from "./forms/useFormAction";
import { useLiveValidation } from "./forms/useLiveValidation";

/**
 * "Reactivate" on an archived job. Full-time / part-time: one button, a new month starts.
 * One-day: a new work date and time (the old one has usually passed); the job is listed until then.
 */
export function ReactivateJob({
  lang,
  jobId,
  oneDay,
  today,
  initial,
  dict,
  buttonClassName,
}: {
  lang: Locale;
  jobId: string;
  oneDay: boolean;
  today: string;
  /** One-day: the current work date and time, as the form shows them */
  initial?: { workDate: string; startTime: string };
  dict: Dictionary;
  buttonClassName: string;
}) {
  const [state, action, pending] = useFormAction(reactivateJob);
  const live = useLiveValidation(state, dict.validation.required);
  const t = dict.myJobs;
  const errors = dict.postJob.errors;
  const err = (field: "workDate" | "startTime") => {
    const key = field === "startTime" ? undefined : state?.errors[field];
    return live.error(field, key ? errors[key] : undefined);
  };
  const hidden = (
    <>
      <input type="hidden" name="lang" value={lang} />
      <input type="hidden" name="id" value={jobId} />
    </>
  );

  if (!oneDay) {
    return (
      <form action={action}>
        {hidden}
        <button disabled={pending} className={buttonClassName} title={t.reactivateNote}>
          {t.reactivate}
        </button>
      </form>
    );
  }

  const v = state?.values ?? { ...initial };
  return (
    // Open again after a failed try, so the errors are visible
    <details open={!!state} className="w-full">
      <summary className={`${buttonClassName} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>{t.reactivate}</summary>
      <form action={action} className="mt-3 space-y-4 rounded-control bg-token-surface-subtle p-4" {...live.formProps}>
        {hidden}
        <p className="text-sm text-muted">{t.reactivateOneDayNote}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={dict.postJob.workDate} error={err("workDate")} required>
            <input
              type="date"
              name="workDate"
              min={today}
              defaultValue={v.workDate}
              required
              data-required={errors.dateRequired}
              data-error={errors.dateInPast}
              aria-invalid={!!err("workDate")}
              className={inputClass}
            />
          </Field>
          <Field label={dict.postJob.startTime} error={err("startTime")} required>
            <input type="time" name="startTime" defaultValue={v.startTime} required data-required={errors.dateRequired} aria-invalid={!!err("startTime")} className={inputClass} />
          </Field>
        </div>
        <p className="text-small text-muted">{dict.postJob.oneDayNote}</p>
        <button disabled={pending} className={buttonClass.primary}>
          {t.reactivateSubmit}
        </button>
      </form>
    </details>
  );
}
