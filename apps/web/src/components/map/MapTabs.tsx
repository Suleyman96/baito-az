import Link from "next/link";
import { pillClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";

/** What the map shows: jobs or job seekers. */
export function MapTabs({ lang, dict, current }: { lang: Locale; dict: Dictionary; current: "jobs" | "workers" }) {
  return (
    <nav aria-label={dict.workerMap.show} className="flex gap-2">
      <Link href={`/${lang}/map`} aria-current={current === "jobs" ? "page" : undefined} className={pillClass}>
        {dict.nav.jobs}
      </Link>
      <Link href={`/${lang}/map/workers`} aria-current={current === "workers" ? "page" : undefined} className={pillClass}>
        {dict.nav.workers}
      </Link>
    </nav>
  );
}
