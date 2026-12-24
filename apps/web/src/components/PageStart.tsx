"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { isKeepingFocus } from "@/lib/keep-focus";
import { hideNotice } from "@/lib/notice";

/** The page shown last. Kept outside the component, which starts anew with another language */
let lastPage: string | undefined;

/**
 * After a link to another page, the keyboard starts at that page's content. The link that had the focus is gone with
 * its page, and Tab would go on from where it was: at the end of the new page. A link in the header or the tab bar
 * is still there and keeps the focus. Next.js reads the new page's title out, but leaves the focus alone.
 */
export function PageStart() {
  const page = usePathname();
  useEffect(() => {
    const changed = lastPage !== undefined && lastPage !== page;
    lastPage = page;
    if (!changed) return;
    // It was about the page before
    hideNotice();
    if (location.hash) return;
    // The old page is hidden a moment after the address changes
    let tries = 20;
    const timer = setInterval(() => {
      // Someone quick may already have pressed a button of the new page, which drops the focus while it is being sent
      if (document.activeElement === document.body && !isKeepingFocus()) document.getElementById("main")?.focus({ preventScroll: true });
      else if (--tries > 0) return;
      clearInterval(timer);
    }, 50);
    return () => clearInterval(timer);
  }, [page]);
  return null;
}
