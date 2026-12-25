import { ActionForm } from "@/components/forms/ActionForm";
import { buttonClass, dangerHover } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { setUserBlocked } from "@/lib/job-actions";

/** "Block" with what it does and a confirmation. Built on <details>, so it also works without JavaScript. */
export function BlockUser({ lang, dict, id, name }: { lang: Locale; dict: Dictionary; id: string; /** For screen readers, in a list */ name: string }) {
  const a = dict.admin;
  return (
    <details className="open:basis-full">
      <summary className={`${buttonClass.small} ${dangerHover} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
        {a.block}
        <span className="sr-only">: {name}</span>
      </summary>
      <ActionForm action={setUserBlocked} className="mt-3 max-w-prose space-y-3 rounded-control bg-token-surface-subtle p-4">
        <input type="hidden" name="lang" value={lang} />
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="block" value="1" />
        <p className="text-small">{a.blockNote}</p>
        <button type="submit" className={buttonClass.primary}>
          {a.blockConfirm}
        </button>
      </ActionForm>
    </details>
  );
}
