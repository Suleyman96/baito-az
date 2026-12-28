"use client";

import { MessageCircle } from "lucide-react";
import Link from "next/link";
import { buttonClass, Field, inputClass, linkClass, noticeClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { confirmPhone, resetWithCode } from "@/lib/auth/phone-code-actions";
import { PHONE_CHARS } from "@/lib/validation-rules";
import { useFormAction } from "../forms/useFormAction";
import { useLiveValidation } from "../forms/useLiveValidation";

function Step({ number, children }: { number: number; children: React.ReactNode }) {
  return (
    <li className="grid grid-cols-[auto_1fr] gap-x-3">
      <span aria-hidden className="grid size-7 place-items-center rounded-full bg-brand-soft text-label text-brand">
        {number}
      </span>
      <div className="min-w-0 space-y-3 pt-0.5">{children}</div>
    </li>
  );
}

/**
 * Two steps on one page: send us the ready WhatsApp message, then type the code from the answer. `purpose`: a new
 * password for a number that is typed here, or confirming the number of the logged-in account.
 */
export function PhoneCodeForm({
  lang,
  purpose,
  next,
  link,
  number,
  minutes,
  t,
  auth,
  checks,
}: {
  lang: Locale;
  purpose: "reset" | "confirm";
  /** Where to go on afterwards, or without confirming */
  next?: string;
  /** Opens WhatsApp with the message ready */
  link: string;
  /** Ours, as shown to people */
  number: string;
  minutes: number;
  t: Dictionary["phoneCode"];
  auth: Dictionary["auth"];
  checks: Dictionary["validation"];
}) {
  const reset = purpose === "reset";
  const [state, action, pending] = useFormAction(reset ? resetWithCode : confirmPhone);
  const live = useLiveValidation(state, checks.required);

  const error = state?.error;
  const phoneError = live.error("phone", error === "phoneInvalid" ? auth.errors.whatsappInvalid : undefined);
  const codeError = live.error("code", error === "codeInvalid" ? t.codeInvalid : error === "codeWrong" ? t.errors.codeWrong : undefined);
  const formError = error === "useEmail" || error === "notConfirmed" || error === "tooManyRequests" ? t.errors[error] : undefined;

  return (
    <form action={action} className="space-y-6" {...live.formProps}>
      <input type="hidden" name="lang" value={lang} />
      {next && <input type="hidden" name="next" value={next} />}
      {formError && (
        <p role="alert" className={noticeClass.error}>
          {formError}
        </p>
      )}
      <ol className="space-y-6">
        <Step number={1}>
          <p>{t.step1}</p>
          {/* A new tab, so that this page is still open for the code */}
          <a href={link} target="_blank" rel="noopener noreferrer" className={`${buttonClass.primary} w-full`}>
            <MessageCircle className="size-5" aria-hidden />
            {t.open}
          </a>
          <p className="text-small text-muted">{t.openHint.replace("{number}", number).replace("{message}", t.message)}</p>
        </Step>
        <Step number={2}>
          <p>{t.step2.replace("{minutes}", String(minutes))}</p>
          {reset && (
            <Field label={t.phone} hint={t.phoneHint} error={phoneError} required>
              <input
                name="phone"
                type="tel"
                inputMode="tel"
                defaultValue={state?.phone}
                autoComplete="tel"
                required
                maxLength={30}
                data-check="whatsapp"
                data-allow={PHONE_CHARS}
                data-error={auth.errors.whatsappInvalid}
                aria-invalid={!!phoneError}
                className={inputClass}
              />
            </Field>
          )}
          <Field label={t.code} error={codeError} required>
            <input
              name="code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              maxLength={10}
              data-check="code"
              data-allow="0-9 \-"
              data-error={t.codeInvalid}
              aria-invalid={!!codeError}
              className={`${inputClass} tracking-widest`}
            />
          </Field>
          <button type="submit" disabled={pending} className={`${buttonClass.primary} w-full`}>
            {reset ? t.next : t.confirm}
          </button>
        </Step>
      </ol>
      <div className="space-y-1 border-t border-line pt-5 text-center">
        <p className="text-small text-muted">{reset ? t.noCode : t.confirmNoCode}</p>
        <Link href={reset ? `/${lang}/forgot-password` : (next ?? `/${lang}/account`)} className={linkClass}>
          {reset ? t.byEmail : t.later}
        </Link>
      </div>
    </form>
  );
}
