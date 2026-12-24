import { Heart } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { JobList } from "@/components/JobCard";
import { PageHeader } from "@/components/PageHeader";
import { Pagination } from "@/components/Pagination";
import { getSaved } from "@/components/SaveJob";
import { JobRowsSkeleton } from "@/components/Skeletons";
import { buttonClass, pageClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUser } from "@/lib/auth/session";
import { t } from "@/lib/format";
import { getSavedJobs } from "@/lib/saved-job-queries";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getDictionary(await getLocale()).saved.title };
}

type SearchParams = PageProps<"/[lang]/my/saved">["searchParams"];

export default async function SavedJobsPage({ searchParams }: PageProps<"/[lang]/my/saved">) {
  const lang = await getLocale();
  const dict = getDictionary(lang);

  return (
    <div className={pageClass}>
      <PageHeader title={dict.saved.title} />
      <Suspense fallback={<JobRowsSkeleton label={dict.home.loading} />}>
        <Saved lang={lang} dict={dict} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const COUNT_ID = "saved-count";
/** Far beyond any real list, and small enough for the database */
const MAX_PAGE = 10_000;

async function Saved({ lang, dict, searchParams }: { lang: Locale; dict: Dictionary; searchParams: SearchParams }) {
  const [user, query] = await Promise.all([getCurrentUser(), searchParams]);
  const path = `/${lang}/my/saved`;
  if (!user) redirect(`/${lang}/login?next=${encodeURIComponent(path)}`);

  const href = (n: number) => (n > 1 ? `${path}?page=${n}` : path);
  const asked = Number(query.page);
  let page = Number.isInteger(asked) && asked >= 1 && asked <= MAX_PAGE ? asked : 1;
  let list = await getSavedJobs(user.id, page);
  // The last job of the last page was taken off the list
  if (page > list.pageCount) {
    page = list.pageCount;
    list = await getSavedJobs(user.id, page);
  }

  return (
    <section className="space-y-3">
      {/* Gets the focus when a job is taken off the list together with its button */}
      <h2 id={COUNT_ID} tabIndex={-1} className="w-fit rounded-small text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
        {list.total > 0 ? t(dict.saved.count, { count: list.total }) : dict.saved.empty}
      </h2>
      {list.total === 0 ? (
        <div className="flex flex-col items-center gap-4 rounded-card bg-token-surface-subtle px-5 py-10 text-center">
          <Heart className="size-10 text-token-text-accent" strokeWidth={1.5} aria-hidden />
          <p className="max-w-sm text-muted">{dict.saved.emptyHint}</p>
          <Link href={`/${lang}/jobs`} className={buttonClass.primary}>
            {dict.applications.browse}
          </Link>
        </div>
      ) : (
        <JobList
          jobs={list.items.map(({ job }) => job)}
          closed={new Set(list.items.filter(({ open }) => !open).map(({ job }) => job.id))}
          saved={getSaved(list.items.map(({ job }) => job.id))}
          focusAfterUnsave={COUNT_ID}
          next={href(page)}
          lang={lang}
          dict={dict}
        />
      )}
      <Pagination dict={dict} page={page} pageCount={list.pageCount} href={href} />
    </section>
  );
}
