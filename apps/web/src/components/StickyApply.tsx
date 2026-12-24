"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const button =
  "flex min-h-14 w-full items-center justify-center rounded-control px-5 text-center text-body-strong transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

const TONE = {
  action: "bg-brand text-on-brand hover:bg-brand-strong",
  success: "bg-success-soft text-success hover:underline",
  neutral: "bg-token-surface-muted hover:underline",
};

/** The visible one: Next.js keeps the job pages visited before in the document, hidden */
const findApplyForm = () => [...document.querySelectorAll<HTMLElement>("#apply")].find((form) => form.getClientRects().length > 0);

/**
 * The job page's main action on phones, always within reach above the tab bar. It leads to the apply form further
 * down (`#apply`) and steps aside while that form is on screen, so its own button is never covered or doubled.
 */
export function StickyApply({ href, label, tone = "action" }: { href: string; label: string; /** "success" and "neutral" (rejected): already applied */ tone?: keyof typeof TONE }) {
  const [formVisible, setFormVisible] = useState(false);

  useEffect(() => {
    const form = findApplyForm();
    if (!form) return;
    const observer = new IntersectionObserver(([entry]) => setFormVisible(entry.isIntersecting), { rootMargin: "0px 0px -140px" });
    observer.observe(form);
    return () => observer.disconnect();
  }, [href]);

  return (
    <div
      data-apply-bar
      hidden={formVisible}
      className="short:static short:border-t-0 short:px-0 fixed inset-x-0 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-20 border-t border-line bg-background px-5 py-2.5 md:bottom-0 md:pb-[calc(0.625rem+env(safe-area-inset-bottom))] lg:hidden"
    >
      <Link
        href={href}
        // The address with "#apply" only scrolls: the keyboard has to get to the form as well
        onClick={() => href === "#apply" && findApplyForm()?.focus({ preventScroll: true })}
        className={`${button} ${TONE[tone]}`}
      >
        {label}
      </Link>
    </div>
  );
}
