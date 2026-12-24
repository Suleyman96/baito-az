import { ActionForm } from "@/components/forms/ActionForm";
import { buttonClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { completeOwnJob } from "@/lib/job-actions";

type CompleteJobProps = {
  lang: Locale;
  dict: Dictionary;
  id: string;
  /** For screen readers, in a list */
  jobTitle: string;
  /** Some applicants have no answer yet, and nobody can be accepted afterwards */
  unanswered: boolean;
};

/** "Mark as completed" with what it means and a confirmation: it cannot be undone. Built on <details>, so it also works without JavaScript. */
export function CompleteJob({ lang, dict, id, jobTitle, unanswered }: CompleteJobProps) {
  const texts = dict.manageJob;
  return (
    <details className="open:basis-full">
      <summary className={`${buttonClass.small} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
        {texts.complete}
        <span className="sr-only">: {jobTitle}</span>
      </summary>
      <ActionForm action={completeOwnJob} className="mt-3 max-w-prose space-y-3 rounded-control bg-token-surface-subtle p-4">
        <input type="hidden" name="lang" value={lang} />
        <input type="hidden" name="id" value={id} />
        <p className="text-small">
          {texts.completeNote} {texts.completeFinal}
        </p>
        {unanswered && <p className="text-small font-semibold">{texts.completeAcceptFirst}</p>}
        <button type="submit" className={buttonClass.primary}>
          {texts.completeConfirm}
        </button>
      </ActionForm>
    </details>
  );
}
