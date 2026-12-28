"use client";

import type { UserPosition } from "@baito/contracts";
import { LocateFixed, LocateOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { buttonClass, dialogClass } from "@/components/ui";
import { findPosition } from "@/lib/map/position";
import type { MapTexts } from "@/lib/map/jobs";

/** explain: before the browser's own question. The others: why there is no position, and what still works */
type Message = "explain" | "refused" | "notFound";

/**
 * "Jobs near me". The browser's question comes only after the visitor pressed this and read what it is for; after a
 * refusal the page stays as it was.
 */
export function NearMe({ texts, withMap, active, onFound, onForget }: { texts: MapTexts["map"]; /** OpenFreeMap sees the area */ withMap: boolean; active: boolean; onFound: (position: UserPosition) => void; onForget: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [message, setMessage] = useState<Message>("explain");
  const [finding, setFinding] = useState(false);
  // An answer that comes after the visitor has left the page is dropped
  const asked = useRef(0);
  useEffect(() => () => void (asked.current = -1), []);

  function open(next: Message) {
    setMessage(next);
    dialog.current?.showModal();
  }

  async function find() {
    dialog.current?.close();
    const request = ++asked.current;
    setFinding(true);
    const found = await findPosition();
    if (asked.current !== request) return;
    setFinding(false);
    if (typeof found === "string") return open(found);
    onFound(found);
    button.current?.focus();
  }

  const [title, text] = {
    explain: [texts.explainTitle, texts.explainText],
    refused: [texts.refusedTitle, texts.refusedText],
    notFound: [texts.notFoundTitle, texts.notFoundText],
  }[message];

  return (
    <>
      <button ref={button} type="button" onClick={active ? onForget : () => open("explain")} aria-busy={finding} className={buttonClass.small}>
        {active ? <LocateOff className="size-5" aria-hidden /> : <LocateFixed className={`size-5 ${finding ? "animate-pulse" : ""}`} aria-hidden />}
        <span aria-live="polite">{active ? texts.forget : finding ? texts.finding : texts.nearMe}</span>
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="near-me-title"
        // Clicking the dimmed area outside the box closes it
        onClick={(e) => e.target === dialog.current && dialog.current.close()}
        className={`${dialogClass} w-[min(94vw,440px)]`}
      >
        <div className="space-y-3 p-5 sm:p-6">
          <h2 id="near-me-title" className="text-title">
            {title}
          </h2>
          <p>{text}</p>
          {message === "explain" && (
            <p className="text-small text-muted">
              {texts.privacy}
              {withMap && ` ${texts.privacyMap}`}
            </p>
          )}
          <div className="flex flex-wrap gap-2.5 pt-2">
            {message === "explain" && (
              <button type="button" onClick={find} className={`${buttonClass.primary} flex-auto`}>
                {texts.continue}
              </button>
            )}
            <button type="button" onClick={() => dialog.current?.close()} className={`${buttonClass.secondary} flex-auto`}>
              {texts.withoutIt}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
