"use client";

import { CheckCircle2, Send, X } from "lucide-react";
import Link from "next/link";
import { useRef, type ReactNode } from "react";
import { buttonClass, dialogClass, Field, inputClass, linkClass, noticeClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { t } from "@/lib/format";
import { sendJobOffer, type OfferFormState } from "@/lib/job-offer-actions";
import { OFFER_MESSAGE_MAX, OFFER_MESSAGE_MIN, type OfferErrorKey } from "@/lib/job-offers";
import { useFormAction } from "../forms/useFormAction";
import { useLiveValidation } from "../forms/useLiveValidation";

type Viewer = "guest" | "employer" | "other";

/**
 * "Təklif göndər" on a job seeker's public profile: a dialog with the two ways to reach them —
 * an offer sent through the site (employers only) and the social links the seeker made public.
 */
export function ContactWorker({
  lang,
  dict,
  workerId,
  workerName,
  viewer,
  jobs,
  loginHref,
  social,
}: {
  lang: Locale;
  dict: Dictionary;
  workerId: string;
  workerName: string;
  viewer: Viewer;
  jobs: { id: string; title: string }[];
  loginHref: string;
  /** The seeker's public social buttons, or null when they have none */
  social: ReactNode;
}) {
  const o = dict.offers;
  const dialog = useRef<HTMLDialogElement>(null);

  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className={`${buttonClass.primary} w-full sm:w-auto`}>
        <Send className="size-4" aria-hidden />
        {o.button}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="contact-title"
        // Clicking the dimmed area outside the box closes it
        onClick={(e) => e.target === dialog.current && dialog.current.close()}
        className={`${dialogClass} w-[min(94vw,520px)]`}
      >
        <div className="space-y-5 p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <h2 id="contact-title" className="text-title">
              {t(o.dialogTitle, { name: workerName })}
            </h2>
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              aria-label={o.close}
              className="-mr-2 -mt-2 flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>

          <section className="space-y-3">
            <h3 className="text-body-strong">{o.siteTitle}</h3>
            {viewer === "employer" ? (
              <OfferForm lang={lang} dict={dict} workerId={workerId} jobs={jobs} />
            ) : viewer === "guest" ? (
              <div className={`${noticeClass.info} space-y-3`}>
                <p>{o.guestText}</p>
                <Link href={loginHref} className={buttonClass.secondary}>
                  {o.login}
                </Link>
              </div>
            ) : (
              <p className={noticeClass.info}>{o.othersText}</p>
            )}
          </section>

          {social && (
            <section className="space-y-3 border-t border-line pt-5">
              <div>
                <h3 className="text-body-strong">{o.socialTitle}</h3>
                <p className="text-sm text-muted">{o.socialHint}</p>
              </div>
              {social}
            </section>
          )}
        </div>
      </dialog>
    </>
  );
}

function OfferForm({ lang, dict, workerId, jobs }: { lang: Locale; dict: Dictionary; workerId: string; jobs: { id: string; title: string }[] }) {
  const o = dict.offers;
  const [state, action, pending] = useFormAction<NonNullable<OfferFormState>>(async (prev, formData) => {
    try {
      return await sendJobOffer(workerId, prev, formData);
    } catch {
      // Network or server failure: keep what was typed and say so
      return { errors: { form: "failed" }, values: { message: String(formData.get("message") ?? ""), jobId: String(formData.get("jobId") ?? "") } };
    }
  });
  const live = useLiveValidation(state, dict.validation.required);
  const error = (field: string) => {
    const key = state?.errors[field];
    return live.error(field, key ? o.errors[key as OfferErrorKey] : undefined);
  };

  if (state?.sent) {
    return (
      <div role="status" className={noticeClass.success}>
        <p className="flex items-start gap-2 font-semibold">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
          {o.sent}
        </p>
        <Link href={`/${lang}/my/offers`} className={`${linkClass} text-success!`}>
          {o.viewSent}
        </Link>
      </div>
    );
  }

  const v = state?.values ?? {};
  return (
    <form key={JSON.stringify(v)} action={action} className="space-y-4" {...live.formProps}>
      <p className="text-sm text-muted">{o.siteHint}</p>
      {error("form") && (
        <p role="alert" className={noticeClass.error}>
          {error("form")}
        </p>
      )}
      {jobs.length > 0 && (
        <Field label={o.job} error={error("jobId")}>
          <select name="jobId" defaultValue={v.jobId ?? ""} aria-invalid={!!error("jobId")} className={inputClass}>
            <option value="">{o.noJob}</option>
            {jobs.map((job) => (
              <option key={job.id} value={job.id}>
                {job.title}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field label={o.message} hint={dict.validation.maxChars.replace("{max}", String(OFFER_MESSAGE_MAX))} error={error("message")} required>
        <textarea
          name="message"
          rows={4}
          required
          minLength={OFFER_MESSAGE_MIN}
          maxLength={OFFER_MESSAGE_MAX}
          data-error={o.errors.messageShort}
          defaultValue={v.message ?? ""}
          placeholder={o.messagePlaceholder}
          aria-invalid={!!error("message")}
          className={inputClass}
        />
      </Field>
      <button type="submit" disabled={pending} className={`${buttonClass.primary} w-full`}>
        <Send className="size-4" aria-hidden />
        {pending ? o.sending : o.send}
      </button>
    </form>
  );
}
