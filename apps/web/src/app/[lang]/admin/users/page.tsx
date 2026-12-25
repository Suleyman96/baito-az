import type { Metadata } from "next";
import { Suspense } from "react";
import { ActionForm } from "@/components/forms/ActionForm";
import { PageHeader } from "@/components/PageHeader";
import { PanelsSkeleton } from "@/components/Skeletons";
import { Badge, buttonClass, EmptyState, inputClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { Avatar } from "@/components/Avatar";
import { AdminResetLink } from "@/components/admin/AdminResetLink";
import { BlockUser } from "@/components/admin/BlockUser";
import { getAdminUsers, parseAdminUsersQuery } from "@/lib/admin";
import { requireAdminPage } from "@/lib/admin-guard";
import { ADMIN_LINK_HOURS } from "@/lib/auth/password-reset";
import { t } from "@/lib/format";
import { setUserBlocked } from "@/lib/job-actions";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getDictionary(await getLocale()).admin.nav.users };
}

export default async function AdminUsersPage({ searchParams }: PageProps<"/[lang]/admin/users">) {
  const lang = await getLocale();
  const dict = getDictionary(lang);

  return (
    <div className="space-y-6">
      <PageHeader title={dict.admin.nav.users} />
      <Suspense fallback={<PanelsSkeleton label={dict.home.loading} heading={false} />}>
        <AdminUsers lang={lang} dict={dict} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function AdminUsers({
  lang,
  dict,
  searchParams,
}: {
  lang: Locale;
  dict: Dictionary;
  searchParams: PageProps<"/[lang]/admin/users">["searchParams"];
}) {
  await requireAdminPage();
  const query = parseAdminUsersQuery(await searchParams);
  const users = await getAdminUsers(query);
  const a = dict.admin;
  const date = new Intl.DateTimeFormat(lang, { timeZone: "Asia/Baku", day: "numeric", month: "short", year: "numeric" });

  return (
    <div className="space-y-4">
      <form action={`/${lang}/admin/users`} className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
        <input type="search" name="q" defaultValue={query.q} placeholder={a.searchUsers} aria-label={a.searchUsers} className={inputClass} />
        <select name="role" defaultValue={query.role ?? ""} aria-label={a.allRoles} className={inputClass}>
          <option value="">{a.allRoles}</option>
          {(["SEEKER", "EMPLOYER", "ADMIN"] as const).map((r) => (
            <option key={r} value={r}>
              {a.roles[r]}
            </option>
          ))}
        </select>
        <button type="submit" className={buttonClass.strong}>
          {a.search}
        </button>
      </form>
      <p className="text-small text-muted">{a.blockHint}</p>

      {users.length === 0 ? (
        <EmptyState text={a.noUsers} />
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {users.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center gap-x-3.5 gap-y-3 py-4">
              <Avatar name={u.name} imageId={u.avatarId} size="md" />
              <div className="min-w-0 flex-1 basis-60 space-y-0.5">
                <p className="flex flex-wrap items-center gap-1.5 text-body-strong">
                  <span id={`user-${u.id}`}>{u.name}</span>
                  <Badge>{a.roles[u.role]}</Badge>
                  {u.blockedAt && <Badge result tone="error">{a.blockedBadge}</Badge>}
                  {u.deletedAt && <Badge>{a.deletedBadge}</Badge>}
                </p>
                <p className="break-words text-small text-muted">{[u.phone, u.email].filter(Boolean).join(" · ")}</p>
                <p className="text-small text-muted">
                  {u.company && u.company.name !== u.name && `${u.company.name} · `}
                  {u.company && `${t(a.jobsCount, { count: u.company._count.jobs })} · `}
                  {t(a.joined, { date: date.format(u.createdAt) })}
                </p>
              </div>
              {/* For someone who cannot use the email reset; not for admins, blocked or deleted accounts (also enforced in the action) */}
              {u.role !== "ADMIN" && !u.blockedAt && !u.deletedAt && (
                <AdminResetLink lang={lang} userId={u.id} hours={ADMIN_LINK_HOURS} t={a.resetLink} />
              )}
              {/* Admins cannot be blocked (also enforced in the action) */}
              {u.role !== "ADMIN" && !u.blockedAt && <BlockUser lang={lang} dict={dict} id={u.id} name={u.name} />}
              {u.role !== "ADMIN" && u.blockedAt && (
                <ActionForm action={setUserBlocked}>
                  <input type="hidden" name="lang" value={lang} />
                  <input type="hidden" name="id" value={u.id} />
                  <input type="hidden" name="block" value="0" />
                  <button aria-describedby={`user-${u.id}`} className={buttonClass.small}>
                    {a.unblock}
                  </button>
                </ActionForm>
              )}
            </li>
          ))}
        </ul>
      )}
      {users.length >= 100 && <p className="text-small text-muted">{a.limitNote}</p>}
    </div>
  );
}
