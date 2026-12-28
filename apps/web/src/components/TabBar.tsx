"use client";

import { BriefcaseBusiness, CalendarCheck, CirclePlus, Heart, House, Map, Send, ShieldCheck, User, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Locale } from "@/i18n/config";

type TabLabel = "discover" | "map" | "saved" | "applications" | "work" | "myJobs" | "post" | "hiring" | "admin" | "profile";
type Tab = { label: TabLabel; path: string; icon: LucideIcon; also: string[] };
/** Visitors see the job seekers' tabs, or VISITOR_EMPLOYER's after saying that they look for workers */
export type TabRole = "SEEKER" | "EMPLOYER" | "ADMIN" | "VISITOR_EMPLOYER";

/*
 * To add a tab, add it here and its label in layout.tsx: the columns adjust by themselves.
 * `path` comes after /{lang}. `also`: other sections during which the tab stays highlighted.
 */
const DISCOVER: Tab = { label: "discover", path: "", icon: House, also: ["/jobs", "/workers", "/companies", "/categories"] };
const TABS: Record<TabRole, Tab[]> = {
  SEEKER: [
    DISCOVER,
    { label: "map", path: "/map", icon: Map, also: [] },
    { label: "saved", path: "/my/saved", icon: Heart, also: [] },
    { label: "applications", path: "/my/applications", icon: Send, also: [] },
    { label: "work", path: "/my/work", icon: CalendarCheck, also: [] },
    { label: "profile", path: "/account", icon: User, also: ["/my/profile", "/my/messages", "/my/offers", "/my/reviews", "/my/notifications", "/login", "/register"] },
  ],
  EMPLOYER: [
    DISCOVER,
    { label: "myJobs", path: "/my/jobs", icon: BriefcaseBusiness, also: [] },
    { label: "post", path: "/jobs/new", icon: CirclePlus, also: [] },
    // Who applied and who was hired, joined by HiringNav: a sixth tab would cut off the labels
    { label: "hiring", path: "/my/applications", icon: Users, also: ["/my/work"] },
    { label: "profile", path: "/account", icon: User, also: ["/my/messages", "/my/offers", "/my/reviews", "/my/saved", "/my/notifications"] },
  ],
  // Their own jobs and applications would only ask them to log in
  VISITOR_EMPLOYER: [
    DISCOVER,
    { label: "post", path: "/jobs/new", icon: CirclePlus, also: [] },
    { label: "profile", path: "/account", icon: User, also: ["/login", "/register"] },
  ],
  ADMIN: [
    DISCOVER,
    { label: "admin", path: "/admin", icon: ShieldCheck, also: [] },
    { label: "profile", path: "/account", icon: User, also: ["/my/saved"] },
  ],
};

/** The phone app-style bar at the bottom of the screen. Its links work for visitors too: private pages ask them to log in. */
export function TabBar({ lang, role, label, labels, badges = {} }: {
  lang: Locale;
  role: TabRole;
  label: string;
  labels: Record<TabLabel, string>;
  /** What is new behind a tab; `spoken` is said instead of the bare number */
  badges?: Partial<Record<TabLabel, { count: number; spoken: string }>>;
}) {
  const pathname = usePathname();
  const isIn = (path: string) => pathname === `/${lang}${path}` || (path !== "" && pathname.startsWith(`/${lang}${path}/`));
  const tabs = TABS[role];
  // The closest one: "/jobs/new" is a tab of its own and also inside "/jobs"
  const closest = tabs.flatMap((tab) => [tab.path, ...tab.also].filter(isIn).map((path) => ({ tab, length: path.length }))).sort((a, b) => b.length - a.length)[0];

  return (
    <>
      {/* Keeps the end of the page clear of the bar */}
      <div aria-hidden className="h-[calc(4.25rem+env(safe-area-inset-bottom))] shrink-0 bg-token-surface-subtle short:hidden md:hidden" />
      <nav aria-label={label} className="short:static fixed inset-x-0 bottom-0 z-20 border-t border-line bg-background px-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] pt-1.5 md:hidden">
        {/* Long labels get more room than short ones: six equal columns would cut them off on a narrow phone */}
        <ul className="flex">
          {tabs.map((tab) => {
            const { label, path, icon: Icon } = tab;
            const active = closest?.tab === tab;
            const badge = badges[label];
            return (
              <li key={label} className="min-w-11 flex-auto">
                <Link
                  href={`/${lang}${path}`}
                  aria-current={active ? "page" : undefined}
                  className={`flex h-13.5 flex-col items-center justify-center gap-1 rounded-small text-caption transition focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent ${
                    active ? "font-bold text-brand" : "text-muted hover:text-foreground"
                  }`}
                >
                  <span className="relative">
                    <Icon className="size-6" strokeWidth={active ? 2.1 : 1.75} aria-hidden />
                    {badge && (
                      <span aria-hidden className="absolute -right-2.5 -top-1.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-accent px-1 text-[11px] font-bold leading-none text-on-brand">
                        {badge.count}
                      </span>
                    )}
                  </span>
                  <span className="max-w-full truncate">{labels[label]}</span>
                  {badge && <span className="sr-only">, {badge.spoken}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
