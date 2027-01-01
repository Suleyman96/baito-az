import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AddToPhone } from "@/components/AddToPhone";
import { Announcer } from "@/components/Announcer";
import { EmailReminder } from "@/components/auth/EmailReminder";
import { ErrorTextsProvider } from "@/components/errors/ErrorTexts";
import { HeaderCounts } from "@/components/HeaderCounts";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { MainNav, NavList, type NavItem } from "@/components/MainNav";
import { Logo } from "@/components/Logo";
import { EARLY_FORMS_SCRIPT } from "@/components/forms/early-forms";
import { INSTALL_SCRIPT } from "@/components/install-script";
import { EARLY_INPUT_SCRIPT } from "@/components/forms/early-input";
import { MobileMenu } from "@/components/MobileMenu";
import { Notice } from "@/components/Notice";
import { PageStart } from "@/components/PageStart";
import { SiteFooter } from "@/components/SiteFooter";
import { TabBar } from "@/components/TabBar";
import { THEME_SCRIPT, ThemeToggle } from "@/components/ThemeToggle";
import { containerClass } from "@/components/ui";
import { UserMenu } from "@/components/UserMenu";
import { site } from "@/config/site";
import { fontVariables } from "@/fonts";
import { hasLocale, locales, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { getPendingCount } from "@/lib/admin";
import { getUnseenAnswerCount, getUnseenApplicationCount } from "@/lib/application-queries";
import { getUnseenReviewCount } from "@/lib/job-review-queries";
import { getCurrentUser } from "@/lib/auth/session";
import { getHomeChoice } from "@/lib/home-choice";
import { t } from "@/lib/format";
import { appUrl } from "@/lib/notification-email";
import { BACKGROUND } from "@/lib/page-colors";
import { countUnreadChats } from "@/server/services/messages";
import { countUnread } from "@/server/services/notifications";
import "./globals.css";

export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  const dict = getDictionary(lang);
  return {
    title: { default: dict.meta.title, template: `%s · ${site.name}` },
    description: dict.meta.description,
    // Prerendered pages read it while building: a new address needs a new deployment
    metadataBase: new URL(appUrl()),
    manifest: `/${lang}/app.webmanifest`,
    // The name under the icon on an iPhone; without it, the title of the page that was open
    appleWebApp: { title: site.name },
    // For the preview of a shared link: Next.js adds each page's own title and description, and opengraph-image.png
    openGraph: { type: "website", siteName: site.name },
  };
}

// The phone's status bar has the color of the page
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: BACKGROUND.light },
    { media: "(prefers-color-scheme: dark)", color: BACKGROUND.dark },
  ],
};

export default async function RootLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = getDictionary(lang);
  const sections: NavItem[] = [
    { href: `/${lang}/jobs`, label: dict.nav.jobs },
    { href: `/${lang}/workers`, label: dict.nav.workers },
    { href: `/${lang}/companies`, label: dict.nav.companies },
  ];
  // The phone menu has room for every section; on wide screens the other two are in the footer
  const allSections: NavItem[] = [
    ...sections,
    { href: `/${lang}/categories`, label: dict.nav.categories },
    { href: `/${lang}/about`, label: dict.nav.about },
  ];
  // The highlighted item depends on the URL, known only at request time; the fallback is the same links unhighlighted
  const nav = (items: NavItem[], layout: "row" | "column") => (
    <Suspense fallback={<NavList items={items} label={dict.nav.main} layout={layout} />}>
      <MainNav items={items} label={dict.nav.main} layout={layout} />
    </Suspense>
  );

  return (
    // The inline script sets data-theme on <html> before React hydrates, hence suppressHydrationWarning
    <html lang={lang} className={`h-full antialiased ${fontVariables}`} suppressHydrationWarning>
      <head>
        {/* Applies the saved theme before the first paint, so the page does not flash */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: EARLY_FORMS_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: INSTALL_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: EARLY_INPUT_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">
        <a
          href="#main"
          className="fixed left-5 top-3 z-40 -translate-y-24 rounded-control bg-token-action-strong px-5 py-3 font-bold text-token-on-action-strong focus:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {dict.nav.skip}
        </a>
        <header className="short:static sticky top-0 z-30 bg-background/95 backdrop-blur">
          <div className={`${containerClass} relative flex h-17 items-center justify-between gap-1 sm:gap-3 lg:h-19`}>
            <div className="flex items-center gap-4 xl:gap-6">
              <Link href={`/${lang}`} aria-label={site.name} className="flex min-h-11 items-center rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
                <Logo narrow />
              </Link>
              <div className="hidden lg:block">{nav(sections, "row")}</div>
            </div>
            <div className="flex items-center gap-1 sm:gap-2">
              {/* Phones have no room for it next to the messages and the bell; there it is in the menu */}
              <span className="hidden sm:flex">
                <ThemeToggle label={dict.nav.theme} />
              </span>
              <Suspense>
                <LanguageSwitcher current={lang} label={dict.nav.language} />
              </Suspense>
              <Suspense>
                <Unread lang={lang} dict={dict} />
              </Suspense>
              <div className="hidden lg:flex">
                <Suspense>
                  <UserMenu lang={lang} dict={dict} layout="row" />
                </Suspense>
              </div>
              <MobileMenu label={dict.nav.menu}>
                {nav(allSections, "column")}
                <div data-keep-open className="flex min-h-11 items-center justify-between px-3 font-semibold sm:hidden">
                  <span aria-hidden>{dict.nav.theme}</span>
                  <ThemeToggle label={dict.nav.theme} />
                </div>
                <AddToPhone t={dict.addToPhone} close={dict.offers.close} />
                <hr className="my-3 border-line" />
                <Suspense>
                  <UserMenu lang={lang} dict={dict} layout="column" />
                </Suspense>
              </MobileMenu>
            </div>
          </div>
        </header>
        {/* Focusable for the link above */}
        <main id="main" tabIndex={-1} className={`${containerClass} flex-1 py-6 focus:outline-none`}>
          <Suspense>
            <EmailReminder lang={lang} t={dict.account} phoneCode={dict.phoneCode} />
          </Suspense>
          <ErrorTextsProvider lang={lang} t={dict.errorPage}>
            {children}
          </ErrorTextsProvider>
        </main>
        <SiteFooter lang={lang} dict={dict} />
        <Announcer />
        <Suspense>
          <PageStart />
        </Suspense>
        <Notice closeLabel={dict.offers.close} />
        <Suspense>
          <RoleTabBar lang={lang} dict={dict} />
        </Suspense>
      </body>
    </html>
  );
}

/** New messages, and what happened to the person's applications, offers and jobs. Admins and visitors have neither */
async function Unread({ lang, dict }: { lang: Locale; dict: Dictionary }) {
  const user = await getCurrentUser();
  if (!user || user.role === "ADMIN") return null;
  const [chats, count] = await Promise.all([countUnreadChats(user), countUnread(user)]);
  const n = dict.notifications;
  return (
    <HeaderCounts
      userId={user.id}
      messages={{ href: `/${lang}/my/messages`, label: dict.messages.title, spoken: t(dict.messages.unreadChats, { count: chats }), count: chats }}
      notifications={{ href: `/${lang}/my/notifications`, label: n.title, spoken: t(n.unread, { count }), count }}
    />
  );
}

/** The phone tab bar, with the tabs of the person's role, or of what a visitor said they look for */
async function RoleTabBar({ lang, dict }: { lang: Locale; dict: Dictionary }) {
  const user = await getCurrentUser();
  const role = user?.role ?? ((await getHomeChoice()) === "workers" ? "VISITOR_EMPLOYER" : "SEEKER");
  const [answers, applications, reviewed, pending] = await Promise.all([
    user && role === "SEEKER" ? getUnseenAnswerCount(user.id) : 0,
    user && role === "EMPLOYER" ? getUnseenApplicationCount(user.id) : 0,
    user && role === "EMPLOYER" ? getUnseenReviewCount(user.id) : 0,
    role === "ADMIN" ? getPendingCount() : 0,
  ]);
  const badge = (count: number, text = dict.applications.newCount) => (count > 0 ? { count, spoken: t(text, { count }) } : undefined);
  const n = dict.nav;
  return (
    <TabBar
      lang={lang}
      role={role}
      label={n.tabs}
      labels={{
        discover: n.tabDiscover,
        map: n.tabMap,
        saved: n.tabSaved,
        applications: n.tabApplications,
        work: n.tabWork,
        myJobs: n.tabMyJobs,
        post: n.tabPost,
        hiring: n.tabHiring,
        admin: n.admin,
        profile: n.tabProfile,
      }}
      badges={{
        applications: badge(answers, dict.applications.newAnswers),
        hiring: badge(applications),
        myJobs: badge(reviewed),
        admin: badge(pending),
      }}
    />
  );
}
