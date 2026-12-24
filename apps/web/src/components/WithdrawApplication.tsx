import { ActionForm } from "@/components/forms/ActionForm";
import { buttonClass, dangerHover } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { withdrawApplication } from "@/lib/application-actions";

/** "Withdraw application" with its confirmation. Built on <details>, so it also works without JavaScript. */
export function WithdrawApplication({ lang, dict, id, jobTitle }: { lang: Locale; dict: Dictionary; id: string; /** For screen readers, in a list */ jobTitle?: string }) {
  const a = dict.applications;
  return (
    <details>
      <summary className={`${buttonClass.small} ${dangerHover} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
        {a.withdraw}
        {jobTitle && <span className="sr-only">: {jobTitle}</span>}
      </summary>
      <ActionForm action={withdrawApplication} className="mt-3 max-w-prose space-y-3 rounded-control bg-token-surface-subtle p-4">
        <input type="hidden" name="lang" value={lang} />
        <input type="hidden" name="id" value={id} />
        <p className="text-small">{a.withdrawNote}</p>
        <button type="submit" className={buttonClass.primary}>
          {a.withdrawConfirm}
        </button>
      </ActionForm>
    </details>
  );
}
