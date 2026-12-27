"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { buttonClass, Field, inputClass, linkClass, noticeClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { requestPasswordReset, resetPassword } from "@/lib/auth/password-reset-actions";
import { MAX_EMAIL_LENGTH } from "@/lib/validation-rules";
import { useFormAction } from "../forms/useFormAction";
import { useLiveValidation } from "../forms/useLiveValidation";

type Texts = { t: Dictionary["passwordReset"]; auth: Dictionary["auth"]; checks: Dictionary["validation"] };

function BackToLogin({ lang, t }: { lang: Locale; t: Texts["t"] }) {
  return (
    <p className="text-center">
      <Link href={`/${lang}/login`} className={linkClass}>
        {t.backToLogin}
      </Link>
    </p>
  );
}

/** "Forgot password": asks for the email; the answer is the same whether or not the account exists. `children`: the way for a phone */
export function ForgotPasswordForm({ lang, minutes, t, auth, checks, children }: { lang: Locale; minutes: number; children: ReactNode } & Texts) {
  const [state, action, pending] = useFormAction(requestPasswordReset);
  const live = useLiveValidation(state, checks.required);

  if (state?.sent) {
    return (
      <div className="space-y-4">
        <p role="status" className={noticeClass.success}>
          {t.sentText.replace("{email}", state.email).replace("{minutes}", String(minutes))}
        </p>
        <BackToLogin lang={lang} t={t} />
      </div>
    );
  }

  const serverError = state?.error ? auth.errors[state.error] : undefined;
  // Too many requests is about the form, not about what was typed in the field
  const formError = state?.error === "tooManyRequests" ? serverError : undefined;
  const error = live.error("email", formError ? undefined : serverError);
  return (
    <form action={action} className="space-y-5" {...live.formProps}>
      <input type="hidden" name="lang" value={lang} />
      <p className="text-small text-muted">{t.forgotText}</p>
      {formError && (
        <p role="alert" className={noticeClass.error}>
          {formError}
        </p>
      )}
      <Field label={auth.email} error={error} required>
        <input
          name="email"
          type="email"
          inputMode="email"
          defaultValue={state?.email}
          autoComplete="email"
          required
          maxLength={MAX_EMAIL_LENGTH}
          data-check="email"
          data-error={auth.errors.emailInvalid}
          aria-invalid={!!error}
          className={inputClass}
        />
      </Field>
      <button type="submit" disabled={pending} className={`${buttonClass.primary} w-full`}>
        {t.submitRequest}
      </button>
      {children}
      <BackToLogin lang={lang} t={t} />
    </form>
  );
}

/** Shown instead of the form when a reset link is used, expired or wrong */
export function InvalidResetLink({ lang, t }: { lang: Locale; t: Texts["t"] }) {
  return (
    <div className="space-y-4">
      <p role="alert" className={noticeClass.error}>
        <strong className="block">{t.invalidTitle}</strong>
        {t.invalidText}
      </p>
      <Link href={`/${lang}/forgot-password`} className={`${buttonClass.primary} w-full`}>
        {t.requestNew}
      </Link>
      <BackToLogin lang={lang} t={t} />
    </div>
  );
}

/** The new password, through a reset link */
export function ResetPasswordForm({ lang, token, t, auth, checks }: { lang: Locale; token: string } & Texts) {
  const [state, action, pending] = useFormAction(resetPassword);
  const live = useLiveValidation(state, checks.required);
  // The link was used up or expired while the page was open
  if (state?.error === "linkInvalid") return <InvalidResetLink lang={lang} t={t} />;

  const error = live.error("password", state?.error ? auth.errors[state.error] : undefined);
  return (
    <form action={action} className="space-y-5" {...live.formProps}>
      <input type="hidden" name="lang" value={lang} />
      <input type="hidden" name="token" value={token} />
      <p className="text-small text-muted">{t.resetText}</p>
      <Field label={t.newPassword} hint={auth.passwordHint} error={error} required>
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          data-check="password"
          data-error={auth.passwordHint}
          data-error-long={auth.errors.passwordLong}
          aria-invalid={!!error}
          className={inputClass}
        />
      </Field>
      <button type="submit" disabled={pending} className={`${buttonClass.primary} w-full`}>
        {t.submitReset}
      </button>
    </form>
  );
}
