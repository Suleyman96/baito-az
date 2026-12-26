import { MapPin } from "lucide-react";
import { DISTRICT_SLUGS } from "@/config/site";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { districtName } from "@/lib/format";
import { SearchField } from "../SearchField";

/** The home page's search: what (or, for employers, who), and in which city or district. All other filters are on the page it opens. */
export function HomeSearch({ lang, dict, find = "jobs" }: { lang: Locale; dict: Dictionary; find?: "jobs" | "workers" }) {
  const text = find === "workers" ? dict.workers.searchPlaceholder : undefined;
  return (
    <form action={`/${lang}/${find}`} role="search" className="flex flex-col gap-2.5 lg:flex-row">
      <SearchField dict={dict} placeholder={text} label={text} />
      <div className="relative lg:w-60 lg:shrink-0">
        <MapPin className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-brand lg:left-5" aria-hidden />
        <select
          name="district"
          defaultValue=""
          aria-label={dict.home.allDistricts}
          className="h-12 w-full rounded-control border border-transparent bg-token-surface-muted pl-12.5 pr-4 text-label focus-visible:outline-2 focus-visible:outline-accent lg:h-16 lg:rounded-card lg:text-base lg:font-bold"
        >
          <option value="">{dict.home.allDistricts}</option>
          {DISTRICT_SLUGS.map((slug) => (
            <option key={slug} value={slug}>
              {districtName(dict, slug)}
            </option>
          ))}
        </select>
      </div>
    </form>
  );
}
