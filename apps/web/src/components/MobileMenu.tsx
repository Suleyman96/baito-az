"use client";

import { Menu, X } from "lucide-react";
import { useRef, type MouseEvent, type ReactNode } from "react";
import { useClosingMenu } from "./useClosingMenu";

/**
 * Phone menu behind a ☰ button. Built on <details>, so it also opens without JavaScript;
 * it closes itself when a link or button inside it is clicked, with Escape and when the focus leaves it.
 */
export function MobileMenu({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useClosingMenu(ref);
  const closeOnNavigate = (e: MouseEvent) => {
    // Buttons marked data-keep-open (e.g. logout, which first asks in a dialog) leave the menu open
    const el = (e.target as HTMLElement).closest("a, button");
    if (el && !el.closest("[data-keep-open], dialog") && ref.current) ref.current.open = false;
  };

  return (
    <details ref={ref} className="group lg:hidden">
      <summary
        aria-label={label}
        className="flex size-11 cursor-pointer list-none items-center justify-center rounded-control hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden"
      >
        <Menu className="size-6 group-open:hidden" aria-hidden />
        <X className="hidden size-6 group-open:block" aria-hidden />
      </summary>
      <div onClick={closeOnNavigate} className="absolute inset-x-0 top-full max-h-[calc(100dvh-4.5rem)] overflow-y-auto border-b border-line bg-background px-5 pb-5 pt-2 shadow-lg sm:px-8">
        {children}
      </div>
    </details>
  );
}
