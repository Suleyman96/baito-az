"use client";

import { CheckCircle2, Flag, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { MAX_REPORT_DETAILS, REPORT_REASONS, type ReportTarget } from "@baito/contracts";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { sendChatReport, sendReport, type ReportErrorKey, type ReportFormState } from "@/lib/report-actions";
import { useFormAction } from "./forms/useFormAction";
import { useLiveValidation } from "./forms/useLiveValidation";
import { reportLinkClass } from "./report-link";
import { buttonClass, dialogClass, Field, FieldGroup, inputClass, noticeClass } from "./ui";

export type ReportTexts = { report: Dictionary["report"]; close: string; required: string; maxChars: string };
type Props = { lang: Locale; targetType: ReportTarget; targetId: string; /** What is reported, for screen readers */ subject: string; texts: ReportTexts; /** In a conversation: says that the messages of the other person go with the report. Shows only the icon */ chatNote?: string };

/** "Report" and its dialog, for someone who is logged in. Use Report, which also handles visitors and one's own content. */
export function ReportButton(props: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // The form is only made when it is asked for: a list can have many of these. It stays then, with what was typed
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    if (asked > 0) dialog.current?.showModal();
  }, [asked]);
  const { report: r, close } = props.texts;

  return (
    // One box, so that the closed dialog does not add space in lists
    <div>
      <button type="button" onClick={() => setAsked((n) => n + 1)} aria-label={`${r.button}: ${props.subject}`} title={props.chatNote && r.button} className={props.chatNote ? "flex size-11 items-center justify-center rounded-control text-muted hover:bg-surface-2 hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent" : reportLinkClass}>
        <Flag className={props.chatNote ? "size-5" : "size-4 shrink-0"} aria-hidden />
        {!props.chatNote && r.button}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        // Clicking the dimmed area outside the box closes it
        onClick={(e) => e.target === dialog.current && dialog.current.close()}
        className={`${dialogClass} w-[min(94vw,480px)] text-left`}
      >
        {asked > 0 && (
          <div className="space-y-5 p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <h2 id={titleId} className="text-title">
                {r.titles[props.targetType]}
              </h2>
              <button
                type="button"
                onClick={() => dialog.current?.close()}
                aria-label={close}
                className="-mr-2 -mt-2 flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
              >
                <X className="size-5" aria-hidden />
              </button>
            </div>
            <ReportForm {...props} onClose={() => dialog.current?.close()} />
          </div>
        )}
      </dialog>
    </div>
  );
}

type State = Omit<NonNullable<ReportFormState>, "errors"> & { errors: Partial<Record<"form" | "reason" | "details", ReportErrorKey | "failed">> };

function ReportForm({ lang, targetType, targetId, texts, chatNote, onClose }: Props & { onClose: () => void }) {
  const r = texts.report;
  const [state, action, pending, answers] = useFormAction<State>(async (_previous, formData) => {
    try {
      return await (chatNote ? sendChatReport(targetId, formData) : sendReport(targetType, targetId, undefined, formData));
    } catch {
      // Network or server failure: keep what was typed and say so
      return { errors: { form: "failed" }, values: { reason: String(formData.get("reason") ?? ""), details: String(formData.get("details") ?? "") } };
    }
  });
  const live = useLiveValidation(state, texts.required);
  const error = (field: "form" | "reason" | "details") => {
    const key = state?.errors[field];
    return live.error(field, key && r.errors[key]);
  };
  const sent = useRef<HTMLDivElement>(null);
  // The form with the focused button is gone
  useEffect(() => {
    if (state?.sent) sent.current?.focus();
  }, [state?.sent]);

  if (state?.sent) {
    return (
      <div className="space-y-5">
        <div ref={sent} role="status" tabIndex={-1} className={`${noticeClass.success} flex items-start gap-2 outline-none`}>
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>{r.sent}</p>
        </div>
        <button type="button" onClick={onClose} className={`${buttonClass.secondary} w-full`}>
          {texts.close}
        </button>
      </div>
    );
  }

  return (
    <form key={answers} action={action} className="space-y-5" {...live.formProps}>
      <input type="hidden" name="lang" value={lang} />
      <p className="text-small text-muted">
        {r.note} {chatNote}
      </p>
      {error("form") && (
        <p role="alert" className={noticeClass.error}>
          {error("form")}
        </p>
      )}
      <FieldGroup label={r.reason} error={error("reason")} required>
        <div>
          {REPORT_REASONS.map((reason) => (
            <label key={reason} className="flex min-h-11 cursor-pointer items-center gap-3 py-1.5">
              <input
                type="radio"
                name="reason"
                value={reason}
                required
                data-required={r.errors.reasonRequired}
                defaultChecked={state?.values.reason === reason}
                className="size-5 shrink-0 accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              />
              {r.reasons[reason]}
            </label>
          ))}
        </div>
      </FieldGroup>
      <Field label={r.details} hint={texts.maxChars.replace("{max}", String(MAX_REPORT_DETAILS))} error={error("details")}>
        <textarea name="details" rows={3} maxLength={MAX_REPORT_DETAILS} defaultValue={state?.values.details} placeholder={r.detailsPlaceholder} aria-invalid={!!error("details")} className={inputClass} />
      </Field>
      <button type="submit" disabled={pending} className={`${buttonClass.primary} w-full`}>
        {pending ? r.sending : r.submit}
      </button>
    </form>
  );
}
