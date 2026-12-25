import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CategoryIcon, categoryTint } from "@/components/CategoryIcon";
import { PageHeader } from "@/components/PageHeader";
import { CardGridSkeleton } from "@/components/Skeletons";
import { pageClass } from "@/components/ui";
import { site } from "@/config/site";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { getCategoryCounts } from "@/lib/companies";
import { filtersHref } from "@/lib/filters";
import { t } from "@/lib/format";
import { pageAddress } from "@/lib/page-address";

export async function generateMetadata(): Promise<Metadata> {
  const { title, subtitle } = getDictionary(await getLocale()).categoriesPage;
  return { title, description: subtitle, alternates: await pageAddress("/categories") };
}

export default async function CategoriesPage() {
  const lang = await getLocale();
  const dict = getDictionary(lang);

  return (
    <div className={pageClass}>
      <PageHeader title={dict.categoriesPage.title} subtitle={dict.categoriesPage.subtitle} />
      <Suspense fallback={<CardGridSkeleton label={dict.home.loading} />}>
        <CategoryGrid lang={lang} dict={dict} />
      </Suspense>
    </div>
  );
}

async function CategoryGrid({ lang, dict }: { lang: Locale; dict: Dictionary }) {
  const counts = await getCategoryCounts();
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
      {site.categories.map((slug) => {
        const count = counts[slug] ?? 0;
        return (
          <li key={slug}>
            <Link
              href={filtersHref(lang, {}, { category: slug })}
              className="group flex items-center gap-4 rounded-card border border-line bg-surface p-4 transition hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <span className="flex size-14 shrink-0 items-center justify-center rounded-tile" style={categoryTint(slug)}>
                <CategoryIcon slug={slug} className="size-7" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-body-strong group-hover:text-brand">{dict.categories[slug]}</span>
                <span className="text-small text-muted">
                  {count ? t(dict.categoriesPage.count, { count }) : dict.categoriesPage.none}
                </span>
              </span>
              <ArrowRight className="size-5 text-muted transition group-hover:translate-x-0.5 group-hover:text-brand" aria-hidden />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
