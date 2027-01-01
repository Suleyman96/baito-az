import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { getPendingCount } from "@/lib/admin";
import { getUnseenAnswerCount, getUnseenApplicationCount } from "@/lib/application-queries";
import { getUnseenOfferCount } from "@/lib/job-offer-queries";
import { getUnseenReviewCount } from "@/lib/job-review-queries";
import { countPendingReviews } from "@/lib/review-queries";
import { logout } from "@/lib/auth/actions";
import { getCurrentUser } from "@/lib/auth/session";
import { t } from "@/lib/format";
import { countUnreadChats } from "@/server/services/messages";
import { AccountMenu } from "./AccountMenu";
import { Avatar } from "./Avatar";
import { LogoutButton } from "./LogoutButton";
import { buttonClass } from "./ui";

/** `spoken`: said instead of the bare number */
const badge = (count: number, spoken?: string) =>
  count > 0 && (
    <>
      <span aria-hidden={spoken ? true : undefined} className="ml-1.5 rounded-full bg-accent px-1.5 py-0.5 text-xs font-bold text-on-brand">
        {count}
      </span>
      {spoken && <span className="sr-only">, {spoken}</span>}
    </>
  );

/**
 * Account links. "row" is the desktop header: the main action plus an account dropdown, so the
 * header keeps room for the site's section links. "column" lists everything in the phone menu.
 * Reads the session cookie, so it must render inside <Suspense>.
 */
export async function UserMenu({ lang, dict, layout }: { lang: Locale; dict: Dictionary; layout: "row" | "column" }) {
  const user = await getCurrentUser();
  const column = layout === "column";
  const link = `flex items-center min-h-11 rounded-small px-3 py-2 font-semibold text-foreground hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent ${column ? "text-base" : "text-label"}`;
  // Employers' and visitors' main action, the dark button of the design
  const postJob = (
    <Link href={`/${lang}/jobs/new`} className={`${buttonClass.strong} whitespace-nowrap ${column ? "" : "min-h-11.5! text-label"}`}>
      {dict.nav.postJob}
    </Link>
  );

  if (!user) {
    return (
      <div className={column ? "flex flex-col items-stretch gap-1" : "flex items-center gap-1"}>
        {column && postJob}
        <Link href={`/${lang}/login`} className={`${link} ${column ? "mt-1" : ""}`}>
          {dict.nav.login}
        </Link>
        {/* On narrower desktops the header has no room for it; the login page links there too */}
        <Link href={`/${lang}/register`} className={`${link} ${column ? "" : "hidden xl:flex"}`}>
          {dict.nav.register}
        </Link>
        {!column && <span className="ml-3">{postJob}</span>}
      </div>
    );
  }

  // Admins see how many jobs wait for review; employers, how many applications they have not opened
  // yet and how many of their jobs were approved or rejected since they last looked
  const pending = user.role === "ADMIN" ? await getPendingCount() : 0;
  const unseen = user.role === "EMPLOYER" ? await getUnseenApplicationCount(user.id) : 0;
  const reviews = user.role === "EMPLOYER" ? await getUnseenReviewCount(user.id) : 0;
  const offers = await getUnseenOfferCount(user.id, user.role);
  // Job seekers see how many of their applications have a new answer
  const answers = user.role === "SEEKER" ? await getUnseenAnswerCount(user.id) : 0;

  const [chats, toReview] = await Promise.all([countUnreadChats(user), countPendingReviews(user)]);

  const accountLinks = (
    <form action={logout} className="flex flex-col items-stretch gap-1">
      <input type="hidden" name="lang" value={lang} />
      <Link href={`/${lang}/account`} className={`${link} gap-2`}>
        <Avatar name={user.name} imageId={user.avatarId} size="sm" />
        <span className="min-w-0">
          <span className="block truncate font-semibold">{user.name}</span>
          <span className="block text-xs font-normal text-muted">{dict.account.title}</span>
        </span>
      </Link>
      {user.role !== "ADMIN" && (
        <Link href={`/${lang}/my/messages`} className={link}>
          {dict.messages.title}
          {badge(chats, t(dict.messages.unreadChats, { count: chats }))}
        </Link>
      )}
      <Link href={`/${lang}/my/saved`} className={link}>
        {dict.saved.title}
      </Link>
      {user.role === "EMPLOYER" && (
        <>
          <Link href={`/${lang}/my/applications`} className={link}>
            {dict.nav.applications}
            {badge(unseen)}
          </Link>
          <Link href={`/${lang}/my/jobs`} className={link}>
            {dict.nav.myJobs}
            {badge(reviews)}
          </Link>
          <Link href={`/${lang}/my/work`} className={link}>
            {dict.work.employer.title}
          </Link>
          <Link href={`/${lang}/my/offers`} className={link}>
            {dict.nav.offersSent}
            {badge(offers)}
          </Link>
        </>
      )}
      {user.role === "SEEKER" && (
        <>
          <Link href={`/${lang}/my/alerts`} className={link}>
            {dict.alerts.title}
          </Link>
          <Link href={`/${lang}/my/profile`} className={link}>
            {dict.nav.myProfile}
          </Link>
          <Link href={`/${lang}/my/applications`} className={link}>
            {dict.nav.myApplications}
            {badge(answers, t(dict.applications.newAnswers, { count: answers }))}
          </Link>
          <Link href={`/${lang}/my/work`} className={link}>
            {dict.work.seeker.title}
          </Link>
          <Link href={`/${lang}/my/offers`} className={link}>
            {dict.nav.offersReceived}
            {badge(offers)}
          </Link>
        </>
      )}
      {user.role === "ADMIN" && (
        <Link href={`/${lang}/admin`} className={link}>
          {dict.nav.admin}
          {badge(pending)}
        </Link>
      )}
      {user.role !== "ADMIN" && (
        <Link href={`/${lang}/my/reviews`} className={link}>
          {dict.nav.reviews}
          {badge(toReview, t(dict.reviews.toWrite, { count: toReview }))}
        </Link>
      )}
      <hr className="my-1 border-line" />
      <LogoutButton
        className={`${link} gap-2`}
        showLabel
        texts={{ logout: dict.auth.logout, question: dict.auth.logoutQuestion, cancel: dict.auth.cancel }}
      />
    </form>
  );

  if (column) {
    return (
      <div className="flex flex-col items-stretch gap-2">
        {user.role === "EMPLOYER" && postJob}
        {accountLinks}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      {user.role === "EMPLOYER" && postJob}
      <AccountMenu
        label={user.name}
        note={pending > 0 ? t(dict.applications.newCount, { count: pending }) : undefined}
        trigger={
          <span className="relative flex items-center gap-2">
            <Avatar name={user.name} imageId={user.avatarId} size="sm" />
            <span className="hidden max-w-36 truncate text-label xl:inline">{user.name}</span>
            {/* An admin's waiting jobs stay visible while the menu is closed; everyone else has the bell for that */}
            {pending > 0 && (
              <span className="absolute -left-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-accent text-[11px] font-bold text-on-brand">
                {pending}
              </span>
            )}
          </span>
        }
      >
        {accountLinks}
      </AccountMenu>
    </div>
  );
}
