"use client";

import { ChevronDown } from "lucide-react";
import { useRef, type MouseEvent, type ReactNode } from "react";
import { useClosingMenu } from "./useClosingMenu";

/**
 * Account dropdown in the desktop header: the photo (and name on wide screens) opens a panel
 * with the account links. Built on <details>, so it also opens without JavaScript; closes on
 * outside clicks, Escape, and after choosing a link.
 */
export function AccountMenu({ label, note, trigger, children }: { label: string; /** Read out after the label: what waits inside */ note?: string; trigger: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);

  useClosingMenu(ref);

  // Choosing a link closes the panel; the logout button keeps it open, since its confirm dialog lives inside
  const closeOnNavigate = (e: MouseEvent) => {
    const el = (e.target as HTMLElement).closest("a, button");
    if (el && !el.closest("[data-keep-open], dialog") && ref.current) ref.current.open = false;
  };

  return (
    <details ref={ref} className="group relative">
      <summary
        aria-label={label}
        aria-description={note}
        title={label}
        className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-control px-2 py-1.5 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden"
      >
        {trigger}
        <ChevronDown className="size-4 text-muted transition group-open:rotate-180" aria-hidden />
      </summary>
      <div onClick={closeOnNavigate} className="absolute right-0 top-full z-40 mt-2 w-64 rounded-card border border-line bg-surface p-2 shadow-md">
        {children}
      </div>
    </details>
  );
}
