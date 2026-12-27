import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { getUnseenApplicationCount } from "@/lib/application-queries";
import { t } from "@/lib/format";
import { countWork } from "@/server/services/hires";
import { pillClass } from "./ui";

/** Joins the pages that an employer reaches with one tab: who applied, who works for them, and who did before */
export async function HiringNav({ lang, dict, userId, current }: { lang: Locale; dict: Dictionary; userId: string; current: "applications" | "current" | "past" }) {
  const [unseen, work] = await Promise.all([getUnseenApplicationCount(userId), countWork({ id: userId, role: "EMPLOYER" })]);
  const { applications: a, work: w } = dict;
  const pages = [
    { key: "applications", href: `/${lang}/my/applications`, label: a.titleEmployer },
    { key: "current", href: `/${lang}/my/work`, label: t(w.employer.current, { count: work.current }) },
    { key: "past", href: `/${lang}/my/work?view=past`, label: t(w.employer.past, { count: work.past }) },
  ];
  return (
    <nav aria-label={w.views} className="flex flex-wrap gap-2">
      {pages.map(({ key, href, label }) => (
        <Link key={key} href={href} aria-current={key === current ? "page" : undefined} className={pillClass}>
          {label}
          {key === "applications" && unseen > 0 && (
            <>
              <span aria-hidden className="rounded-full bg-accent px-1.5 py-0.5 text-xs font-bold text-on-brand">
                {unseen}
              </span>
              <span className="sr-only">, {t(a.newCount, { count: unseen })}</span>
            </>
          )}
        </Link>
      ))}
    </nav>
  );
}
