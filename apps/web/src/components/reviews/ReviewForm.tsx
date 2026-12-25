"use client";

import { CheckCircle2, Star } from "lucide-react";
import { useState } from "react";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { t } from "@/lib/format";
import { submitReview } from "@/lib/review-actions";
import { useFormAction } from "../forms/useFormAction";
import { useLiveValidation } from "../forms/useLiveValidation";
import { buttonClass, Field, FieldGroup, inputClass, noticeClass } from "../ui";

/**
 * Star rating + comment for one person on one completed job. The stars are a radio group,
 * so they work with the keyboard (arrow keys) and without JavaScript.
 */
export function ReviewForm({ lang, dict, jobId, subjectId }: { lang: Locale; dict: Dictionary; jobId: string; subjectId: string }) {
  const [state, action, pending, answers] = useFormAction(submitReview.bind(null, jobId, subjectId));
  const [hover, setHover] = useState(0);
  const [rating, setRating] = useState(Number(state?.values?.rating) || 0);
  const r = dict.reviews;
  const live = useLiveValidation(state, dict.validation.required);

  if (state?.saved) {
    return (
      <p role="status" className={`${noticeClass.success} flex items-center gap-2`}>
        <CheckCircle2 className="size-4" aria-hidden />
        {r.saved}
      </p>
    );
  }

  // Written in another tab: there is nothing left to fill in
  if (state?.error === "alreadyReviewed") {
    return (
      <p role="alert" className={noticeClass.error}>
        {r.errors.alreadyReviewed}
      </p>
    );
  }

  const shown = hover || rating;
  return (
    // key: mounted anew after an answer, the fields take the returned values (useFormAction)
    <form key={answers} action={action} className="space-y-4" {...live.formProps}>
      <input type="hidden" name="lang" value={lang} />
      <FieldGroup label={r.rateLabel} error={live.error("rating")} required>
        <div className="flex gap-1" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} onMouseEnter={() => setHover(n)} className="flex size-11 cursor-pointer items-center justify-center rounded-small has-focus-visible:outline-2 has-focus-visible:outline-accent">
              <input
                type="radio"
                name="rating"
                value={n}
                checked={rating === n}
                onChange={() => setRating(n)}
                required
                data-required={r.errors.ratingInvalid}
                className="sr-only"
              />
              <Star className={`size-7 transition ${n <= shown ? "fill-token-rating text-token-rating" : "text-line-strong"}`} aria-hidden />
              <span className="sr-only">{t(r.star, { count: n })}</span>
            </label>
          ))}
        </div>
      </FieldGroup>
      <Field label={r.commentLabel} hint={dict.validation.maxChars.replace("{max}", "1000")} error={live.error("comment")} required>
        <textarea
          name="comment"
          rows={3}
          required
          minLength={5}
          maxLength={1000}
          defaultValue={state?.values?.comment}
          placeholder={r.commentPlaceholder}
          data-error={r.errors.commentShort}
          aria-invalid={!!live.error("comment")}
          className={inputClass}
        />
      </Field>
      {state?.error && (
        <p role="alert" className={noticeClass.error}>
          {r.errors[state.error]}
        </p>
      )}
      <button type="submit" disabled={pending} className={buttonClass.primary}>
        {pending ? r.sending : r.submit}
      </button>
    </form>
  );
}
