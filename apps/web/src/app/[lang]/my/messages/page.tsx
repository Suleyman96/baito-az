import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Avatar } from "@/components/Avatar";
import { PageHeader } from "@/components/PageHeader";
import { PanelsSkeleton } from "@/components/Skeletons";
import { buttonClass, EmptyState, pageClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUser } from "@/lib/auth/session";
import { t } from "@/lib/format";
import { messageDay, messageTime } from "@/lib/messages";
import { listChats } from "@/server/services/messages";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getDictionary(await getLocale()).messages.title };
}

export default async function MessagesPage() {
  const lang = await getLocale();
  const dict = getDictionary(lang);

  return (
    <Suspense fallback={<PanelsSkeleton label={dict.home.loading} />}>
      <Chats lang={lang} dict={dict} />
    </Suspense>
  );
}

/** Everyone the user can write to, the latest message first */
async function Chats({ lang, dict }: { lang: Locale; dict: Dictionary }) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${lang}/login?next=${encodeURIComponent(`/${lang}/my/messages`)}`);
  if (user.role === "ADMIN") redirect(`/${lang}/admin`);
  const chats = await listChats(user);
  const m = dict.messages;
  const employer = user.role === "EMPLOYER";

  return (
    <div className={`${pageClass} mx-auto max-w-3xl`}>
      <PageHeader title={m.title} subtitle={m.subtitle} />
      {chats.length === 0 ? (
        <EmptyState text={employer ? m.emptyEmployer : m.emptySeeker}>
          <Link href={employer ? `/${lang}/my/applications` : `/${lang}/jobs`} className={buttonClass.primary}>
            {employer ? dict.work.seeApplications : dict.applications.browse}
          </Link>
        </EmptyState>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {chats.map(({ partner, jobTitle, unread, last }) => {
            const day = last && messageDay(last.createdAt, lang, m);
            return (
              <li key={partner.id}>
                <Link
                  href={`/${lang}/my/messages/${partner.id}`}
                  className={`group -mx-3 flex items-center gap-3.5 rounded-control px-3 py-4 transition hover:bg-token-surface-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent ${unread > 0 ? "bg-accent-tint" : ""}`}
                >
                  <Avatar name={partner.name} imageId={partner.avatarId} size="md" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate text-body-strong group-hover:text-brand">{partner.name}</span>
                      {last && <span className="shrink-0 text-small text-muted">{day === m.today ? messageTime(last.createdAt) : day}</span>}
                    </span>
                    {jobTitle && <span className="block truncate text-small text-muted">{jobTitle}</span>}
                    <span className="flex items-center justify-between gap-3">
                      <span className={`min-w-0 truncate text-small ${unread > 0 ? "font-semibold" : "text-muted"}`}>
                        {last ? `${last.mine ? `${m.you} ` : ""}${last.text ?? m.deleted}` : m.none}
                      </span>
                      {unread > 0 && (
                        <>
                          <span aria-hidden className="shrink-0 rounded-full bg-accent px-1.5 py-0.5 text-xs font-bold text-on-brand">
                            {unread > 99 ? "99+" : unread}
                          </span>
                          <span className="sr-only">, {t(m.unread, { count: unread })}</span>
                        </>
                      )}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
