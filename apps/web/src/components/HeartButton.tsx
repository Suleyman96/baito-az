"use client";

import { Heart } from "lucide-react";
import { unstable_rethrow } from "next/navigation";
import { startTransition, useOptimistic, type FormEvent } from "react";
import type { Locale } from "@/i18n/config";
import { hideNotice, showNotice } from "@/lib/notice";
import { saveJob, unsaveJob } from "@/lib/saved-job-actions";
import { submitHeart } from "@/lib/saved-job-form";

export type HeartTexts = { save: string; unsave: string; unavailable: string; failed: string };

/**
 * Saves a job or takes it off the saved list. A plain form, so it also works before the page's JavaScript has
 * started; with it the heart changes at once, and changes back with a message if that did not work.
 */
export function HeartButton({
  jobId,
  lang,
  saved,
  guest,
  next,
  texts,
  className,
  iconClassName,
  focusAfterUnsave,
}: {
  jobId: string;
  lang: Locale;
  saved: boolean;
  /** Not logged in: the button leads to the login page, so the heart does not change first */
  guest: boolean;
  /** The page to come back to after logging in or a plain form; the job's own page if left out */
  next?: string;
  texts: HeartTexts;
  className: string;
  iconClassName: string;
  /** Id of the element that gets the focus when unsaving takes this button off the page */
  focusAfterUnsave?: string;
}) {
  // The saved state itself comes from the server: the action refreshes the page
  const [shown, setShown] = useOptimistic(saved);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const save = !shown;
    hideNotice();
    startTransition(async () => {
      if (!guest) setShown(save);
      try {
        const result = await (save ? saveJob : unsaveJob)(jobId, undefined, formData);
        if (result?.error) showNotice(texts.unavailable);
        else if (!save && focusAfterUnsave) document.getElementById(focusAfterUnsave)?.focus();
      } catch (error) {
        // Going to the login page is not a failure
        unstable_rethrow(error);
        showNotice(texts.failed);
      }
    });
  }

  return (
    <form action={submitHeart.bind(null, jobId, !saved)} onSubmit={submit} className={className}>
      <input type="hidden" name="lang" value={lang} />
      {next && <input type="hidden" name="next" value={next} />}
      <button
        type="submit"
        aria-label={shown ? texts.unsave : texts.save}
        title={shown ? texts.unsave : texts.save}
        className={`flex size-full items-center justify-center rounded-full transition hover:text-token-text-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent ${shown ? "text-token-text-accent" : "text-muted"}`}
      >
        <Heart className={iconClassName} fill={shown ? "currentColor" : "none"} strokeWidth={1.9} aria-hidden />
      </button>
    </form>
  );
}
