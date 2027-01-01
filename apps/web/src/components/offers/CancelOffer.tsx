import { ActionForm } from "@/components/forms/ActionForm";
import { buttonClass, dangerHover } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { cancelJobOffer } from "@/lib/job-offer-actions";

/** Calls off an accepted offer, for either side, after a confirmation. Built on <details>, as in WithdrawApplication. */
export function CancelOffer({ lang, dict, id, name }: { lang: Locale; dict: Dictionary; id: string; /** For screen readers, in a list */ name: string }) {
  const o = dict.offers;
  return (
    <details>
      <summary className={`${buttonClass.small} ${dangerHover} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
        {o.cancel}
        <span className="sr-only">: {name}</span>
      </summary>
      <ActionForm action={cancelJobOffer} className="mt-3 max-w-prose space-y-3 rounded-control bg-token-surface-subtle p-4">
        <input type="hidden" name="lang" value={lang} />
        <input type="hidden" name="id" value={id} />
        <p className="text-small">{o.cancelNote}</p>
        <button type="submit" className={buttonClass.primary}>
          {o.cancelConfirm}
        </button>
      </ActionForm>
    </details>
  );
}
