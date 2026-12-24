"use client";

import { CheckCircle2, FileText, Upload } from "lucide-react";
import Link from "next/link";

import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { applyToJob } from "@/lib/application-actions";
import { t } from "@/lib/format";
import { buttonClass, Field, inputClass, linkClass, noticeClass } from "./ui";
import { useFormAction } from "./forms/useFormAction";

/** Apply form on a job page for a logged-in job seeker who has not applied yet. */
export function ApplyPanel({
  lang,
  dict,
  jobId,
  resumeFile,
  resumeRequired,
}: {
  lang: Locale;
  dict: Dictionary;
  jobId: string;
  /** File name of the seeker's current CV, or null */
  resumeFile: string | null;
  resumeRequired: boolean;
}) {
  const [state, action, pending] = useFormAction(applyToJob.bind(null, jobId));
  const a = dict.apply;

  // After a successful apply the page refreshes into the "already applied" card; this covers the moment between
  if (state?.applied) {
    return (
      <p role="status" className={`${noticeClass.success} flex items-start gap-2`}>
        <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
        {a.success}
      </p>
    );
  }

  const blocked = resumeRequired && !resumeFile;

  return (
    <form id="apply" tabIndex={-1} aria-label={a.submit} action={action} className="scroll-mt-24 space-y-4 focus:outline-none">
      <input type="hidden" name="lang" value={lang} />
      {resumeFile ? (
        <p className="flex items-start gap-2 text-small text-muted">
          <FileText className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
          {t(a.withResume, { file: resumeFile })}
        </p>
      ) : (
        <div className={blocked ? noticeClass.warning : noticeClass.info}>
          <p>{blocked ? a.resumeRequired : a.withoutResume}</p>
          <Link href={`/${lang}/account#resume`} className={`${linkClass} ${blocked ? "text-warning!" : ""}`}>
            <Upload className="size-4" aria-hidden />
            {a.uploadResume}
          </Link>
        </div>
      )}
      {!blocked && (
        <>
          <Field label={a.messageLabel} hint={dict.validation.maxChars.replace("{max}", "1000")}>
            <textarea name="message" rows={3} maxLength={1000} defaultValue={state?.message} placeholder={a.messagePlaceholder} className={inputClass} />
          </Field>
          <button type="submit" disabled={pending} className={`${buttonClass.primary} w-full`}>
            {pending ? a.sending : a.submit}
          </button>
        </>
      )}
      {state?.error && (
        <p role="alert" className={noticeClass.error}>
          {a.errors[state.error]}
        </p>
      )}
    </form>
  );
}
