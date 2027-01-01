"use client";

import { Building2, Search } from "lucide-react";
import Link from "next/link";

import { buttonClass, Field, FieldNote, inputClass, linkClass, noticeClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { login, register, type AuthFormState } from "@/lib/auth/actions";
import { MAX_EMAIL_LENGTH, NAME_CHARS, PHONE_CHARS } from "@/lib/validation-rules";
import { useFormAction } from "../forms/useFormAction";
import { useLiveValidation } from "../forms/useLiveValidation";

type Texts = Dictionary["auth"];
type CheckTexts = Dictionary["validation"];

// "I accept the {terms} and the {privacy}" with both names as links. They open in a new tab,
// so reading them does not lose what was typed in the form
function TermsText({ lang, t }: { lang: Locale; t: Texts }) {
  const links: Record<string, { href: string; label: string }> = {
    "{terms}": { href: `/${lang}/terms`, label: t.termsLink },
    "{privacy}": { href: `/${lang}/privacy-policy`, label: t.privacyLink },
  };
  return t.acceptTerms.split(/(\{terms\}|\{privacy\})/).map((part) => {
    const link = links[part];
    if (!link) return part;
    return (
      <Link key={part} href={link.href} target="_blank" className="font-bold text-token-text-link underline-offset-4 hover:underline">
        {link.label}
      </Link>
    );
  });
}

function errorText(t: Texts, state: AuthFormState, field: string) {
  const key = state?.errors[field];
  return key ? t.errors[key] : undefined;
}

export function RegisterForm({ lang, next, role, t, checks }: { lang: Locale; next?: string; role: "SEEKER" | "EMPLOYER"; t: Texts; checks: CheckTexts }) {
  const [state, action, pending] = useFormAction(register);
  const v = state?.values ?? {};
  const live = useLiveValidation(state, checks.required);
  const err = (field: string) => live.error(field, errorText(t, state, field));
  const formError = errorText(t, state, "form");
  const selectedRole = v.role === "EMPLOYER" || v.role === "SEEKER" ? v.role : role;

  return (
    // "group" lets the company field react to the employer radio with CSS only, so it also works without JavaScript
    <form action={action} className="group space-y-5" {...live.formProps}>
      <input type="hidden" name="lang" value={lang} />
      {next && <input type="hidden" name="next" value={next} />}

      {formError && (
        <p role="alert" className={noticeClass.error}>
          {formError}
        </p>
      )}

      <fieldset>
        <legend className="mb-2 text-label">{t.roleQuestion}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {(["SEEKER", "EMPLOYER"] as const).map((r) => (
            <label
              key={r}
              className="grid cursor-pointer grid-cols-[auto_1fr] content-center items-center gap-x-3 rounded-control border-2 border-line bg-surface p-3.5 transition hover:border-line-strong has-checked:border-accent has-checked:bg-brand-soft has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
            >
              <input
                type="radio"
                name="role"
                value={r}
                id={`role-${r}`}
                defaultChecked={selectedRole === r}
                className="sr-only"
              />
              {r === "SEEKER" ? <Search className="row-span-2 size-6 text-brand" aria-hidden /> : <Building2 className="row-span-2 size-6 text-brand" aria-hidden />}
              <span className="text-label">{r === "SEEKER" ? t.roleSeeker : t.roleEmployer}</span>
              <span className="text-small text-muted">{r === "SEEKER" ? t.roleSeekerHint : t.roleEmployerHint}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <Field label={t.name} error={err("name")} required>
        <input
          name="name"
          defaultValue={v.name}
          autoComplete="name"
          required
          maxLength={80}
          data-check="name"
          data-allow={NAME_CHARS}
          data-error={t.errors.nameInvalid}
          aria-invalid={!!err("name")}
          className={inputClass}
        />
      </Field>

      <div className="hidden group-has-[#role-EMPLOYER:checked]:block">
        <Field label={t.companyName} hint={t.companyHint} error={err("companyName")}>
          <input
            name="companyName"
            defaultValue={v.companyName}
            autoComplete="organization"
            maxLength={100}
            data-check="company"
            data-error={t.errors.companyNameInvalid}
            aria-invalid={!!err("companyName")}
            className={inputClass}
          />
        </Field>
      </div>

      <div className="space-y-4 rounded-control bg-token-surface-subtle p-4">
        <p className="text-small text-muted">{t.contactHint}</p>
        <Field label={t.phone} hint={t.phoneHint} error={err("phone")}>
          <input
            name="phone"
            type="tel"
            inputMode="tel"
            defaultValue={v.phone}
            autoComplete="tel"
            maxLength={20}
            data-check="phone"
            data-allow={PHONE_CHARS}
            data-error={t.errors.phoneInvalid}
            aria-invalid={!!err("phone")}
            className={inputClass}
          />
        </Field>
        <Field label={t.whatsappPhone} hint={t.whatsappPhoneHint} error={err("whatsappPhone")}>
          <input
            name="whatsappPhone"
            type="tel"
            inputMode="tel"
            defaultValue={v.whatsappPhone}
            autoComplete="off"
            maxLength={30}
            data-check="whatsapp"
            data-allow={PHONE_CHARS}
            data-error={t.errors.whatsappInvalid}
            aria-invalid={!!err("whatsappPhone")}
            className={inputClass}
          />
        </Field>
        <Field label={t.email} hint={t.emailHint} error={err("email")}>
          <input
            name="email"
            type="email"
            inputMode="email"
            defaultValue={v.email}
            autoComplete="email"
            maxLength={MAX_EMAIL_LENGTH}
            data-check="email"
            data-error={t.errors.emailInvalid}
            aria-invalid={!!err("email")}
            className={inputClass}
          />
        </Field>
      </div>

      <Field label={t.password} hint={t.passwordHint} error={err("password")} required>
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          data-check="password"
          data-error={t.passwordHint}
          data-error-long={t.errors.passwordLong}
          aria-invalid={!!err("password")}
          className={inputClass}
        />
      </Field>

      <div className="space-y-1.5">
        <label className="flex min-h-11 cursor-pointer items-start gap-3 py-1 text-small">
          <input
            type="checkbox"
            name="acceptTerms"
            defaultChecked={v.acceptTerms === "on"}
            required
            data-required={t.errors.termsRequired}
            aria-invalid={!!err("acceptTerms")}
            aria-describedby={err("acceptTerms") ? "acceptTerms-error" : undefined}
            className="size-5 shrink-0 accent-accent"
          />
          <span>
            <TermsText lang={lang} t={t} />
          </span>
        </label>
        <FieldNote id="acceptTerms-error" error={err("acceptTerms")} />
      </div>

      <button type="submit" disabled={pending} className={`${buttonClass.primary} w-full`}>
        {t.submitRegister}
      </button>
      <p className="text-center text-small text-muted">
        {t.haveAccount}{" "}
        <Link href={`/${lang}/login${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-bold text-token-text-link underline-offset-4 hover:underline">
          {t.submitLogin}
        </Link>
      </p>
    </form>
  );
}

/** `reason`: why the page they came from needs a login. `notice`: a success message from the step before (e.g. "password updated") */
export function LoginForm({
  lang,
  next,
  reason,
  notice,
  forgotLink,
  t,
  checks,
}: {
  lang: Locale;
  next?: string;
  reason?: string;
  notice?: string;
  forgotLink: string;
  t: Texts;
  checks: CheckTexts;
}) {
  const [state, action, pending] = useFormAction(login);
  const formError = errorText(t, state, "form");
  const wrong = state?.errors.form === "invalidCredentials";
  // Only "fill in" here: any password may be an old one, and the identifier is an email or a phone
  const live = useLiveValidation(state, checks.required);

  return (
    <form action={action} className="space-y-5" {...live.formProps}>
      <input type="hidden" name="lang" value={lang} />
      {next && <input type="hidden" name="next" value={next} />}

      {reason && <p className="text-muted">{reason}</p>}
      {formError ? (
        <p role="alert" className={noticeClass.error}>
          {formError}
        </p>
      ) : (
        notice && (
          <p role="status" className={noticeClass.success}>
            {notice}
          </p>
        )
      )}
      <Field label={t.identifier} hint={t.phoneHint} error={live.error("identifier")} required>
        <input name="identifier" defaultValue={state?.values.identifier} autoComplete="username" required maxLength={MAX_EMAIL_LENGTH} aria-invalid={wrong} className={inputClass} />
      </Field>
      <Field label={t.password} error={live.error("password")} required>
        <input name="password" type="password" autoComplete="current-password" required aria-invalid={wrong} className={inputClass} />
      </Field>
      <p className="-mt-3 text-right">
        <Link href={`/${lang}/forgot-password`} className={linkClass}>
          {forgotLink}
        </Link>
      </p>

      <button type="submit" disabled={pending} className={`${buttonClass.primary} w-full`}>
        {t.submitLogin}
      </button>
      <div className="space-y-2 border-t border-line pt-5">
        <p className="text-center text-small text-muted">{t.noAccount}</p>
        <Link href={`/${lang}/register${next ? `?next=${encodeURIComponent(next)}` : ""}`} className={`${buttonClass.secondary} w-full`}>
          {t.submitRegister}
        </Link>
      </div>
    </form>
  );
}
