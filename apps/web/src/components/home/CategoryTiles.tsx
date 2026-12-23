import Link from "next/link";
import { site } from "@/config/site";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { filtersHref } from "@/lib/filters";
import { CategoryIcon, categoryTint } from "../CategoryIcon";

// Eight fit one row; these two stay in the jobs page's filters and on the categories page
const LEFT_OUT: readonly string[] = ["it", "office"];

/** Colored shortcuts to a category's jobs: a sideways strip on phones, one row on wide screens. */
export function CategoryTiles({ lang, dict }: { lang: Locale; dict: Dictionary }) {
  return (
    <nav aria-label={dict.nav.categories}>
      <ul className="-mx-5 flex gap-2.5 overflow-x-auto px-5 py-1 [scrollbar-width:none] sm:-mx-8 sm:px-8 lg:mx-0 lg:grid lg:grid-cols-8 lg:overflow-visible lg:px-0">
        {site.categories
          .filter((slug) => !LEFT_OUT.includes(slug))
          .map((slug) => (
            <li key={slug} className="shrink-0 lg:min-w-0">
              <Link
                href={filtersHref(lang, {}, { category: slug })}
                style={{ backgroundColor: categoryTint(slug).backgroundColor }}
                className="flex h-23 min-w-24.5 flex-col justify-between rounded-tile p-3 text-small font-bold leading-tight transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent dark:hover:brightness-125 lg:h-24.5"
              >
                <CategoryIcon slug={slug} className="size-7" />
                {dict.categoriesShort[slug]}
              </Link>
            </li>
          ))}
      </ul>
    </nav>
  );
}
