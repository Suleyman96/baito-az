"use client";

import { X } from "lucide-react";
import { useSyncExternalStore } from "react";
import { getNotice, hideNotice, subscribeToNotice } from "@/lib/notice";

/** Where showNotice() messages appear: above the phone's tab bar. Always on the page, so screen readers announce them. */
export function Notice({ closeLabel }: { closeLabel: string }) {
  const text = useSyncExternalStore(subscribeToNotice, getNotice, () => "");
  return (
    <div role="alert" className="pointer-events-none fixed inset-x-0 bottom-[calc(10rem+env(safe-area-inset-bottom))] z-40 flex justify-center px-5 lg:bottom-8">
      {text && (
        <p className="pointer-events-auto flex max-w-md items-center gap-2 rounded-control bg-token-action-strong py-1.5 pl-4 pr-1.5 text-small font-semibold text-token-on-action-strong">
          <span className="py-1.5">{text}</span>
          <button
            type="button"
            onClick={hideNotice}
            aria-label={closeLabel}
            className="flex size-11 shrink-0 items-center justify-center rounded-small hover:bg-token-on-action-strong/15 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-current"
          >
            <X className="size-5" aria-hidden />
          </button>
        </p>
      )}
    </div>
  );
}
