import Link from "next/link";
import { buttonClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";

/** For a job seeker whom employers cannot find: they have no work profile yet, or it is hidden. */
export function ProfileReminder({ profile, lang, dict }: { profile: "missing" | "hidden"; lang: Locale; dict: Dictionary }) {
  const missing = profile === "missing";
  return (
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-card bg-accent-tint p-5">
      <div className="min-w-60 flex-1 space-y-1">
        <h2 className="text-body-strong">{dict.home.profileTitle}</h2>
        <p>{missing ? dict.home.profileMissing : dict.home.profileHidden}</p>
      </div>
      <Link href={`/${lang}/my/profile`} className={missing ? buttonClass.primary : buttonClass.secondary}>
        {missing ? dict.home.profileFill : dict.home.profileOpen}
      </Link>
    </section>
  );
}
