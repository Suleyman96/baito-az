import { BriefcaseBusiness, FileText, Mail, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import type { Notification } from "@baito/contracts";
import { ActionForm } from "@/components/forms/ActionForm";
import { PageHeader } from "@/components/PageHeader";
import { PanelsSkeleton } from "@/components/Skeletons";
import { buttonClass, cardClass, EmptyState, linkClass, pageClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUser } from "@/lib/auth/session";
import { t } from "@/lib/format";
import { readAllNotifications } from "@/lib/notification-actions";
import { notificationPath, notificationText } from "@/lib/notification-text";
import { listNotifications } from "@/server/services/notifications";

const PER_PAGE = 30;

export async function generateMetadata(): Promise<Metadata> {
  return { title: getDictionary(await getLocale()).notifications.title };
}

export default async function NotificationsPage({ searchParams }: PageProps<"/[lang]/my/notifications">) {
  const lang = await getLocale();
  const dict = getDictionary(lang);

  return (
    <div className={`${pageClass} mx-auto max-w-3xl`}>
      <PageHeader title={dict.notifications.title} />
      <Suspense fallback={<PanelsSkeleton label={dict.home.loading} heading={false} />}>
        <Notifications lang={lang} dict={dict} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

/** Looking at the list marks nothing as read: that is up to the page behind each line, or the button */
async function Notifications({ lang, dict, searchParams }: { lang: Locale; dict: Dictionary; searchParams: PageProps<"/[lang]/my/notifications">["searchParams"] }) {
  const user = await getCurrentUser();
  const path = `/${lang}/my/notifications`;
  if (!user) redirect(`/${lang}/login?next=${encodeURIComponent(path)}`);
  if (user.role === "ADMIN") redirect(`/${lang}/admin`);
  const { after } = await searchParams;
  const list = await listNotifications(user, { limit: PER_PAGE, cursor: typeof after === "string" ? after : undefined });
  if (!list.ok) notFound();
  const n = dict.notifications;
  const { items, nextCursor, unreadCount } = list.data;

  if (items.length === 0 && !after) return <EmptyState text={`${n.empty}. ${user.role === "SEEKER" ? n.emptySeeker : n.emptyEmployer}`} />;
  return (
    <div className="space-y-4">
      {unreadCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <p className="text-small text-muted">{t(n.unread, { count: unreadCount })}</p>
          <ActionForm action={readAllNotifications}>
            <button className={`${linkClass} min-h-11`}>{n.readAll}</button>
          </ActionForm>
        </div>
      )}
      <ul className={`${cardClass} divide-y divide-line overflow-hidden`}>
        {items.map((item) => (
          <NotificationRow key={item.id} item={item} lang={lang} dict={dict} />
        ))}
      </ul>
      {(nextCursor || after) && (
        <nav aria-label={dict.home.pages} className="flex flex-wrap justify-center gap-3">
          {after && (
            <Link href={path} className={buttonClass.secondary}>
              {n.newest}
            </Link>
          )}
          {nextCursor && (
            <Link href={`${path}?after=${nextCursor}`} className={buttonClass.secondary}>
              {n.older}
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}

const ICONS: Partial<Record<Notification["type"], LucideIcon>> = { NEW_JOB: BriefcaseBusiness, NEW_OFFER: Mail, OFFER_REPLY: Mail, OFFER_CANCELLED: Mail, JOB_APPROVED: BriefcaseBusiness, JOB_REJECTED: BriefcaseBusiness, JOB_ARCHIVED: BriefcaseBusiness };

function NotificationRow({ item, lang, dict }: { item: Notification; lang: Locale; dict: Dictionary }) {
  const Icon = ICONS[item.type] ?? FileText;
  const time = new Intl.DateTimeFormat(lang, { timeZone: "Asia/Baku", dateStyle: "medium", timeStyle: "short" }).format(new Date(item.createdAt));
  return (
    <li>
      <Link
        href={`/${lang}${notificationPath(item)}`}
        className="flex min-h-16 items-center gap-3 px-4 py-3 transition hover:bg-surface-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent sm:gap-4 sm:px-6"
      >
        <Icon className={`size-6 shrink-0 ${item.read ? "text-muted" : "text-brand"}`} strokeWidth={1.75} aria-hidden />
        <span className="min-w-0 flex-1">
          {!item.read && <span className="sr-only">{dict.offers.new}. </span>}
          <span className={`block break-words ${item.read ? "" : "font-bold"}`}>{notificationText(item, dict.notifications)}</span>{" "}
          <span className="block break-words text-small text-muted">{[item.job?.title, time].filter(Boolean).join(" · ")}</span>
        </span>
        {!item.read && <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-accent" />}
      </Link>
    </li>
  );
}
