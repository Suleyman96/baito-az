"use client";

import { useState } from "react";
import { buttonClass, Field, inputClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { createAdminResetLink } from "@/lib/auth/password-reset-actions";
import { useFormAction } from "../forms/useFormAction";

/** "Make a reset link" for one user; the link is shown here once, to copy and hand over */
export function AdminResetLink({ lang, userId, hours, t }: { lang: Locale; userId: string; hours: number; t: Dictionary["admin"]["resetLink"] }) {
  const [state, action, pending] = useFormAction(createAdminResetLink);
  // The link that was copied, so a newly made link shows "copy" again
  const [copiedLink, setCopiedLink] = useState<string>();

  return (
    <div className="space-y-2">
      <form action={action}>
        <input type="hidden" name="lang" value={lang} />
        <input type="hidden" name="id" value={userId} />
        <button type="submit" disabled={pending} className={buttonClass.small}>
          {t.create}
        </button>
      </form>
      {state?.error && (
        <p role="alert" className="text-small font-semibold text-error">
          {t.notAllowed}
        </p>
      )}
      {state?.link && (
        <div role="status" className="space-y-3 rounded-control bg-token-surface-subtle p-4 text-small sm:max-w-md">
          <Field label={t.label}>
            <input readOnly value={state.link} onFocus={(e) => e.target.select()} className={`${inputClass} font-mono text-small!`} />
          </Field>
          <button
            type="button"
            onClick={() => navigator.clipboard.writeText(state.link!).then(() => setCopiedLink(state.link))}
            className={`${buttonClass.small} bg-background!`}
          >
            {copiedLink === state.link ? t.copied : t.copy}
          </button>
          <p className="text-muted">{t.hint.replace("{hours}", String(hours))}</p>
        </div>
      )}
    </div>
  );
}
