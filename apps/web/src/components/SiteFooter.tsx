import Link from "next/link";
import type { ReactNode } from "react";
import { isDistrict, site } from "@/config/site";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { districtName } from "@/lib/format";
import { CurrentYear } from "./CurrentYear";
import { Logo } from "./Logo";
import { containerClass } from "./ui";

const link = "flex min-h-11 items-center rounded-small transition hover:text-brand hover:underline focus-visible:outline-2 focus-visible:outline-accent sm:min-h-8 sm:w-fit";

function Column({ title, children }: { title: string; children: ReactNode }) {
  return (
    <nav aria-label={title} className="space-y-1.5">
      <p className="text-label text-foreground">{title}</p>
      <ul className="text-small">{children}</ul>
    </nav>
  );
}

/** Site footer: what Baito.az is, links to the pages that exist, district shortcuts and the copyright line. */
export function SiteFooter({ lang, dict }: { lang: Locale; dict: Dictionary }) {
  const f = dict.footer;
  // Shortcuts to a few districts' jobs; every other city and district is one click away on the jobs page.
  // Filtered against the official list, so a district removed from the data never leaves a broken link
  const districts = site.homeDistricts.filter(isDistrict);
  const [before, after] = f.copyright.split("{year}");

  return (
    <footer className="bg-token-surface-subtle text-muted">
      <div className={containerClass}>
        <div className="grid grid-cols-2 gap-x-6 gap-y-7 py-9 lg:grid-cols-[1.6fr_repeat(4,1fr)]">
          <div className="col-span-2 space-y-3 text-foreground lg:col-span-1 lg:max-w-64">
            <Logo />
            <p className="text-small text-muted">{f.tagline}</p>
          </div>

          <Column title={f.seekersTitle}>
            <li>
              <Link href={`/${lang}/jobs`} className={link}>
                {f.jobs}
              </Link>
            </li>
            <li>
              <Link href={`/${lang}/categories`} className={link}>
                {dict.nav.categories}
              </Link>
            </li>
            <li>
              <Link href={`/${lang}/workers`} className={link}>
                {f.workers}
              </Link>
            </li>
            <li>
              <Link href={`/${lang}/companies`} className={link}>
                {dict.nav.companies}
              </Link>
            </li>
            <li>
              {/* New visitors sign up and land on the profile form; signed-in job seekers go straight to it */}
              <Link href={`/${lang}/register?next=${encodeURIComponent(`/${lang}/my/profile`)}`} className={link}>
                {f.createProfile}
              </Link>
            </li>
          </Column>

          <Column title={f.employersTitle}>
            <li>
              {/* Guests are sent to employer sign-up and come back to the form */}
              <Link href={`/${lang}/jobs/new`} className={link}>
                {f.postJob}
              </Link>
            </li>
            <li>
              <Link href={`/${lang}/workers`} className={link}>
                {f.findCandidates}
              </Link>
            </li>
          </Column>

          <Column title={site.name}>
            <li>
              <Link href={`/${lang}/about`} className={link}>
                {f.about}
              </Link>
            </li>
            <li>
              <Link href={`/${lang}/about#contact`} className={link}>
                {f.contact}
              </Link>
            </li>
            <li>
              <Link href={`/${lang}/privacy-policy`} className={link}>
                {f.privacy}
              </Link>
            </li>
            <li>
              <Link href={`/${lang}/terms`} className={link}>
                {f.terms}
              </Link>
            </li>
          </Column>

          <Column title={f.districts}>
            {districts.map((slug) => (
              <li key={slug}>
                <Link href={`/${lang}/jobs?district=${slug}`} className={link}>
                  {districtName(dict, slug)}
                </Link>
              </li>
            ))}
            <li>
              <Link href={`/${lang}/jobs`} className={`${link} font-bold text-foreground`}>
                {/* Non-breaking space: the arrow never wraps alone onto a new line */}
                {f.allDistricts}&nbsp;→
              </Link>
            </li>
          </Column>
        </div>

        <p className="border-t border-line py-5 text-small">
          {before}
          <CurrentYear />
          {after}
        </p>
      </div>
    </footer>
  );
}
