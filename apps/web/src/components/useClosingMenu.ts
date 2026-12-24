"use client";

import { useEffect, type RefObject } from "react";

/**
 * Closes a menu built on <details> with Escape, which gives the focus back to its button, when the focus moves on
 * out of it, so that the open menu does not cover what has the focus, and with a click outside.
 */
export function useClosingMenu(ref: RefObject<HTMLDetailsElement | null>) {
  useEffect(() => {
    const close = (e: Event) => {
      const menu = ref.current;
      if (!menu?.open) return;
      if (e instanceof KeyboardEvent) {
        // An open dialog inside takes the key for itself
        if (e.key !== "Escape" || menu.querySelector("dialog[open]")) return;
        const inside = menu.contains(document.activeElement);
        menu.open = false;
        if (inside) menu.querySelector("summary")?.focus();
      } else if (!menu.contains(e.target as Node)) menu.open = false;
    };
    const events = ["click", "keydown", "focusin"];
    events.forEach((event) => document.addEventListener(event, close));
    return () => events.forEach((event) => document.removeEventListener(event, close));
  }, [ref]);
}
