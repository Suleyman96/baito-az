"use client";

import { Bell, MessageCircle, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

const EVERY = 60 * 1000;
/** Moving through the site asks too, but not at every step */
const AT_MOST_EVERY = 10 * 1000;
/** A page that is left open stops asking, so that the database can go to sleep */
const IDLE_AFTER = 3 * 60 * 1000;

/**
 * The header stays as it was at the last full load, also when a link opens another page. This asks now and then whether
 * the numbers are still right, and draws the page anew only when they are not: every badge then changes together.
 */
function useFreshCount(userId: string, count: number, chats: number) {
  const { refresh } = useRouter();
  const pathname = usePathname();
  const shown = useRef({ count, chats });
  const check = useRef<() => Promise<void>>(undefined);

  useEffect(() => {
    shown.current = { count, chats };
  }, [count, chats]);

  useEffect(() => {
    // The page itself has just been made with the right number
    let askedAt = Date.now();
    let activeAt = Date.now();
    const visible = () => document.visibilityState === "visible";

    async function ask() {
      if (!visible() || Date.now() - askedAt < AT_MOST_EVERY) return;
      askedAt = Date.now();
      try {
        const response = await fetch("/api/unread", { cache: "no-store" });
        if (!response.ok) return;
        const unread: { userId: string; count: number; chats: number } | null = await response.json();
        // Logged out or someone else meanwhile: a refresh would take away what they were writing here
        if (unread?.userId === userId && (unread.count !== shown.current.count || unread.chats !== shown.current.chats) && visible()) refresh();
      } catch {
        // No internet: the next time will do
      }
    }
    check.current = ask;

    const onReturn = () => {
      activeAt = Date.now();
      void ask();
    };
    const onActivity = () => {
      const wasIdle = Date.now() - activeAt > IDLE_AFTER;
      activeAt = Date.now();
      if (wasIdle) void ask();
    };
    const timer = setInterval(() => Date.now() - activeAt <= IDLE_AFTER && void ask(), EVERY);
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("pageshow", onReturn);
    window.addEventListener("pointerdown", onActivity);
    window.addEventListener("keydown", onActivity);
    window.addEventListener("scroll", onActivity, { passive: true });
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("pageshow", onReturn);
      window.removeEventListener("pointerdown", onActivity);
      window.removeEventListener("keydown", onActivity);
      window.removeEventListener("scroll", onActivity);
    };
  }, [userId, refresh]);

  useEffect(() => {
    void check.current?.();
  }, [pathname]);
}

type Counted = { href: string; label: string; /** Said instead of the bare number */ spoken: string; count: number };

/** Messages and notifications in the header, each with how much is unread */
export function HeaderCounts({ userId, messages, notifications }: { userId: string; messages: Counted; notifications: Counted }) {
  useFreshCount(userId, notifications.count, messages.count);
  return (
    <>
      <CountLink icon={MessageCircle} {...messages} />
      <CountLink icon={Bell} {...notifications} />
    </>
  );
}

function CountLink({ icon: Icon, href, label, spoken, count }: Counted & { icon: LucideIcon }) {
  return (
    <Link href={href} title={label} className="relative flex size-11 shrink-0 items-center justify-center rounded-control hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent">
      <Icon className="size-6" strokeWidth={1.75} aria-hidden />
      <span className="sr-only">{count > 0 ? `${label}, ${spoken}` : label}</span>
      {count > 0 && (
        <span aria-hidden className="absolute right-0.5 top-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-accent px-1 text-[11px] font-bold leading-none text-on-brand">
          {count > 9 ? "9+" : count}
        </span>
      )}
    </Link>
  );
}
