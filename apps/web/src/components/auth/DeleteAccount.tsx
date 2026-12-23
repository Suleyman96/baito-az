"use client";

import { AlertTriangle, Trash2 } from "lucide-react";
import { useActionState, useRef } from "react";
import { buttonClass, cardPadding, dangerHover, dialogClass, Field, FieldNote, inputClass, noticeClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { deleteAccount, type AccountFormState } from "@/lib/auth/account-actions";
import { useLiveValidation } from "../forms/useLiveValidation";

const danger = "inline-flex min-h-12.5 items-center justify-center gap-2 rounded-control bg-error px-5 py-2 font-bold text-white transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-error disabled:opacity-60";

/**
 * "Profili sil": a danger section on the profile page and a dialog that says what will happen and
 * asks for confirmation and the current password. The password is checked on the server only.
 */
export function DeleteAccount({ lang, dict, role }: { lang: Locale; dict: Dictionary; role: "SEEKER" | "EMPLOYER" }) {
  const d = dict.account.deleteProfile;
  const dialog = useRef<HTMLDialogElement>(null);
  // Called directly (no wrapper): after a successful delete the action redirects to the goodbye page
  const [state, action, pending] = useActionState<AccountFormState, FormData>(deleteAccount, undefined);
  const live = useLiveValidation(state, dict.validation.required);
  const err = (field: string) => {
    const key = state?.errors[field];
    return live.error(field, key ? dict.auth.errors[key] : undefined);
  };

  return (
    <section className={`${cardPadding} rounded-card border border-error/40 bg-surface`}>
      <h2 className="text-title text-error">{d.title}</h2>
      <p className="mt-1 text-small text-muted">{d.hint}</p>
      <button type="button" onClick={() => dialog.current?.showModal()} className={`${buttonClass.secondary} mt-4 ${dangerHover}`}>
        <Trash2 className="size-4" aria-hidden />
        {d.button}
      </button>

      <dialog
        ref={dialog}
        aria-labelledby="delete-title"
        onClick={(e) => e.target === dialog.current && !pending && dialog.current.close()}
        className={`${dialogClass} w-[min(94vw,480px)]`}
      >
        <form action={action} className="space-y-4 p-5 sm:p-6" {...live.formProps}>
          <input type="hidden" name="lang" value={lang} />
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-error-soft text-error">
              <AlertTriangle className="size-5" aria-hidden />
            </span>
            <div>
              <h3 id="delete-title" className="text-title">
                {d.dialogTitle}
              </h3>
              <p className="text-sm font-semibold text-error">{d.irreversible}</p>
            </div>
          </div>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
            {(role === "EMPLOYER" ? d.whatEmployer : d.whatSeeker).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          {err("form") && (
            <p role="alert" className={noticeClass.error}>
              {err("form")}
            </p>
          )}
          <Field label={d.password} error={err("password")} required>
            <input name="password" type="password" autoComplete="current-password" required aria-invalid={!!err("password")} className={inputClass} />
          </Field>
          <label className="flex cursor-pointer min-h-11 items-start gap-3 py-1 text-small">
            <input type="checkbox" name="confirm" required data-required={dict.auth.errors.confirmRequired} className="size-5 shrink-0 accent-error" aria-invalid={!!err("confirm")} aria-describedby={err("confirm") ? "confirm-error" : undefined} />
            <span>{d.confirm}</span>
          </label>
          <FieldNote id="confirm-error" error={err("confirm")} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <button type="button" onClick={() => dialog.current?.close()} disabled={pending} autoFocus className={`${buttonClass.secondary} flex-1`}>
              {d.cancel}
            </button>
            <button type="submit" disabled={pending} className={`${danger} flex-1`}>
              <Trash2 className="size-4" aria-hidden />
              {pending ? d.deleting : d.submit}
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
