import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { EmailNews } from "@/components/auth/EmailNews";
import { ActionForm } from "@/components/forms/ActionForm";
import { PageHeader } from "@/components/PageHeader";
import { PanelsSkeleton } from "@/components/Skeletons";
import { buttonClass, cardClass, cardPadding, dangerHover, Field, inputClass, pageClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUser } from "@/lib/auth/session";
import { parseJobFilters } from "@/lib/filters";
import { districtName, t } from "@/lib/format";
import { addJobAlert, removeJobAlert } from "@/lib/job-alert-actions";
import { getFilterOptions } from "@/lib/jobs";
import { listAlerts, MAX_ALERTS } from "@/server/services/job-alerts";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getDictionary(await getLocale()).alerts.title };
}

type SearchParams = PageProps<"/[lang]/my/alerts">["searchParams"];

export default async function AlertsPage({ searchParams }: PageProps<"/[lang]/my/alerts">) {
  const lang = await getLocale();
  const dict = getDictionary(lang);

  return (
    <div className={`${pageClass} mx-auto max-w-3xl`}>
      <PageHeader title={dict.alerts.title} subtitle={dict.alerts.subtitle} />
      <Suspense fallback={<PanelsSkeleton label={dict.home.loading} heading={false} />}>
        <Alerts lang={lang} dict={dict} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

/** ?district=…&category=… fill in the form: the job list links here with what was searched for */
async function Alerts({ lang, dict, searchParams }: { lang: Locale; dict: Dictionary; searchParams: SearchParams }) {
  const [user, query] = await Promise.all([getCurrentUser(), searchParams]);
  const { district, category } = parseJobFilters(query);
  if (!user) {
    const chosen = new URLSearchParams({ ...(district && { district }), ...(category && { category }) }).toString();
    redirect(`/${lang}/login?next=${encodeURIComponent(`/${lang}/my/alerts${chosen ? `?${chosen}` : ""}`)}`);
  }
  if (user.role !== "SEEKER") redirect(`/${lang}`);
  const [alerts, [categories, districts]] = await Promise.all([listAlerts(user), getFilterOptions()]);
  const a = dict.alerts;
  const categoryLabel = (slug: string) => dict.categories[slug as keyof Dictionary["categories"]] ?? slug;

  return (
    <>
      <EmailNews lang={lang} t={dict.account} />
      <section className="space-y-3">
        <h2 className="text-title">{a.yours}</h2>
        {alerts.length === 0 ? (
          <p className="text-muted">{a.none}</p>
        ) : (
          <ul className={`${cardClass} divide-y divide-line`}>
            {alerts.map((alert) => {
              const name = `${alert.district ? districtName(dict, alert.district.slug) : dict.home.allDistricts} · ${alert.category ? categoryLabel(alert.category.slug) : dict.home.allCategories}`;
              return (
                <li key={alert.id} className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6">
                  <span className="min-w-0 break-words font-semibold">{name}</span>
                  <ActionForm action={removeJobAlert}>
                    <input type="hidden" name="lang" value={lang} />
                    <input type="hidden" name="id" value={alert.id} />
                    <button type="submit" className={`${buttonClass.small} ${dangerHover}`}>
                      {a.remove}
                      <span className="sr-only">: {name}</span>
                    </button>
                  </ActionForm>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <section className={`${cardClass} ${cardPadding} space-y-4`}>
        <h2 className="text-title">{a.adding}</h2>
        {alerts.length >= MAX_ALERTS ? (
          <p className="text-muted">{t(a.limit, { count: MAX_ALERTS })}</p>
        ) : (
          <ActionForm action={addJobAlert} className="space-y-4">
            <input type="hidden" name="lang" value={lang} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={a.district}>
                <select name="district" defaultValue={district ?? ""} className={inputClass}>
                  <option value="">{dict.home.allDistricts}</option>
                  {districts.map(({ slug }) => (
                    <option key={slug} value={slug}>
                      {districtName(dict, slug)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={a.category}>
                <select name="category" defaultValue={category ?? ""} className={inputClass}>
                  <option value="">{dict.home.allCategories}</option>
                  {categories.map(({ slug }) => (
                    <option key={slug} value={slug}>
                      {categoryLabel(slug)}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <button type="submit" className={`${buttonClass.primary} w-full sm:w-auto`}>
              {a.add}
            </button>
          </ActionForm>
        )}
      </section>
    </>
  );
}
