"use client";

import { useEffect, useSyncExternalStore } from "react";
import { announce, getAnnouncement, subscribeToAnnouncements } from "@/lib/announce";

/**
 * Speaks announce() messages. Always on the page: screen readers miss a region that arrives together with its text.
 * Also speaks page titles that arrive late. Next.js reads the title (or the heading) out as soon as the address changes,
 * but the title of a page from the database (a job, a company) streams in after that.
 */
export function Announcer() {
  const text = useSyncExternalStore(subscribeToAnnouncements, getAnnouncement, () => "");

  useEffect(() => {
    let title = document.title;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new MutationObserver(() => {
      if (!document.title || document.title === title) return;
      title = document.title;
      clearTimeout(timer);
      // Next.js gets the first word: only what it did not say is said here
      timer = setTimeout(() => {
        const said = document.querySelector("next-route-announcer")?.shadowRoot?.textContent;
        if (!said || !document.title.startsWith(said)) announce(document.title);
      }, 300);
    });
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, []);

  return (
    <div aria-live="polite" aria-atomic data-announcer className="sr-only">
      {text}
    </div>
  );
}
