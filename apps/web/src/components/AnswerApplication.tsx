"use client";

import { Check, X } from "lucide-react";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { updateApplicationStatus, type AnswerState } from "@/lib/application-actions";
import type { ApplicationStatusValue } from "@/lib/applications";
import { useFormAction } from "./forms/useFormAction";
import { MessageLink } from "./messages/MessageLink";
import { buttonClass, dangerHover, noticeClass } from "./ui";

type AnswerApplicationProps = {
  lang: Locale;
  dict: Dictionary;
  id: string;
  status: Exclude<ApplicationStatusValue, "WITHDRAWN">;
  /** The "yes" cannot be taken back any more (isSettled in src/lib/hires.ts) */
  settled: boolean;
  /** Not for work that is over (canHire) */
  canAccept: boolean;
  /** null: they cannot be written to any more */
  applicant: { id: string; name: string } | null;
};

const summaryClass = "cursor-pointer list-none [&::-webkit-details-marker]:hidden";

/** The employer's answer to an application: accept or reject, what was answered, and a way to change it. */
export function AnswerApplication({ lang, dict, id, status, settled, canAccept, applicant }: AnswerApplicationProps) {
  const a = dict.applications;
  const [state, action, pending] = useFormAction<NonNullable<AnswerState>>(async (_prev, formData) => {
    try {
      return await updateApplicationStatus(formData);
    } catch {
      return { error: "failed" };
    }
  });

  const accept = (
    <button type="submit" name="status" value="ACCEPTED" disabled={pending} className={`${buttonClass.primary} w-full`}>
      <Check className="size-5" aria-hidden />
      {a.accept}
    </button>
  );
  const reject = (note: string) => (
    <div className="mt-3 space-y-3 rounded-control bg-token-surface-subtle p-4">
      <p className="text-small">{note}</p>
      <button type="submit" name="status" value="REJECTED" disabled={pending} className={`${buttonClass.secondary} ${dangerHover} w-full`}>
        {a.rejectConfirm}
      </button>
    </div>
  );

  return (
    <form action={action} className="space-y-3 border-t border-line pt-4">
      <input type="hidden" name="lang" value={lang} />
      <input type="hidden" name="id" value={id} />
      {state?.error && (
        <p role="alert" className={noticeClass.error}>
          {a.answerFailed}
        </p>
      )}
      {status === "ACCEPTED" && (
        <>
          <p data-result className={noticeClass.success}>
            {a.accepted}
          </p>
          {applicant && <MessageLink lang={lang} dict={dict} to={applicant.id} name={applicant.name} className={`${buttonClass.primary} w-full`} />}
          {settled ? (
            <p className="text-small text-muted">{a.statusLocked}</p>
          ) : (
            // key: closed again once the answer has changed
            <details key={status}>
              <summary className={`${buttonClass.small} ${summaryClass} w-full`}>{a.changeAnswer}</summary>
              {reject(a.changeNote)}
            </details>
          )}
        </>
      )}
      {status === "REJECTED" && (
        <>
          <p data-result className={noticeClass.info}>
            {a.rejected}
          </p>
          {!canAccept ? (
            <p className="text-small text-muted">{a.acceptClosed}</p>
          ) : (
            <details key={status}>
              <summary className={`${buttonClass.small} ${summaryClass} w-full`}>{a.changeAnswer}</summary>
              <div className="mt-3 space-y-3 rounded-control bg-token-surface-subtle p-4">
                <p className="text-small">{a.changeNote}</p>
                {accept}
              </div>
            </details>
          )}
        </>
      )}
      {(status === "NEW" || status === "REVIEWED") && (
        <>
          <h2 className="text-body-strong">{a.question}</h2>
          {!canAccept ? <p className="text-small text-muted">{a.acceptClosed}</p> : accept}
          <details key={status}>
            <summary className={`${buttonClass.secondary} ${dangerHover} ${summaryClass} w-full`}>
              <X className="size-5" aria-hidden />
              {a.reject}
            </summary>
            {reject(a.rejectNote)}
          </details>
        </>
      )}
    </form>
  );
}
