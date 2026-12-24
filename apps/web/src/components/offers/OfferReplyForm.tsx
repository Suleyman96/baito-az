"use client";

import { Check, X } from "lucide-react";
import { buttonClass, dangerHover, Field, inputClass, noticeClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { respondToOffer, type OfferFormState } from "@/lib/job-offer-actions";
import { OFFER_REPLY_MAX, type OfferErrorKey } from "@/lib/job-offers";
import { useFormAction } from "../forms/useFormAction";

/** The job seeker's answer to an open offer: an optional message, then accept or decline. */
export function OfferReplyForm({ lang, dict, offerId }: { lang: Locale; dict: Dictionary; offerId: string }) {
  const o = dict.offers;
  const [state, action, pending] = useFormAction<NonNullable<OfferFormState>>(async (prev, formData) => {
    try {
      return await respondToOffer(offerId, prev, formData);
    } catch {
      return { errors: { form: "failed" }, values: { reply: String(formData.get("reply") ?? "") } };
    }
  });
  const error = (field: string) => {
    const key = state?.errors[field];
    return key ? o.errors[key as OfferErrorKey] : undefined;
  };

  if (state?.sent) {
    return (
      <p role="status" className={noticeClass.success}>
        ✓ {o.answered}
      </p>
    );
  }

  return (
    <form key={JSON.stringify(state?.values ?? {})} action={action} className="space-y-4 border-t border-line pt-4" noValidate>
      <input type="hidden" name="lang" value={lang} />
      {(error("form") || error("decision")) && (
        <p role="alert" className={noticeClass.error}>
          {error("form") ?? error("decision")}
        </p>
      )}
      <Field label={o.replyLabel} hint={dict.validation.maxChars.replace("{max}", String(OFFER_REPLY_MAX))} error={error("reply")}>
        <textarea
          name="reply"
          rows={2}
          maxLength={OFFER_REPLY_MAX}
          defaultValue={state?.values.reply ?? ""}
          placeholder={o.replyPlaceholder}
          aria-invalid={!!error("reply")}
          className={inputClass}
        />
      </Field>
      <div className="flex flex-wrap gap-2">
        <button type="submit" name="decision" value="ACCEPTED" disabled={pending} className={`${buttonClass.primary} flex-1 sm:flex-none`}>
          <Check className="size-4" aria-hidden />
          {o.accept}
        </button>
        <button type="submit" name="decision" value="DECLINED" disabled={pending} className={`${buttonClass.secondary} flex-1 ${dangerHover} sm:flex-none`}>
          <X className="size-4" aria-hidden />
          {o.decline}
        </button>
      </div>
    </form>
  );
}
