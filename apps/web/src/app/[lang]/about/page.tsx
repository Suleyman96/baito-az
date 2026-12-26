import {
  ArrowRight,
  Building2,
  Eye,
  FileText,
  Handshake,
  Mail,
  Megaphone,
  MessageCircle,
  MousePointerClick,
  Phone,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  Star,
  Target,
  UserRound,
  UserSearch,
  Users,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/PageHeader";
import { buttonClass } from "@/components/ui";
import { site } from "@/config/site";
import { getDictionary, getLocale } from "@/i18n/dictionaries";
import { pageAddress } from "@/lib/page-address";

export async function generateMetadata(): Promise<Metadata> {
  const { title, lead } = getDictionary(await getLocale()).about;
  return { title, description: lead, alternates: await pageAddress("/about") };
}

const icon = "size-5";
// Icons for the "What we offer", "Who it is for" and "Values" items, in the dictionary's order
const OFFER_ICONS = [Megaphone, Search, FileText, Users, Send, Star];
const AUDIENCE_ICONS = [UserSearch, Building2, UserRound];
const VALUE_ICONS = [Smartphone, Eye, MousePointerClick, ShieldCheck];

function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="text-heading">{children}</h2>;
}

// Static content: the whole page is prerendered per language
export default async function AboutPage() {
  const lang = await getLocale();
  const dict = getDictionary(lang);
  const a = dict.about;
  const { email, phone, whatsapp } = site.contact as { email: string; phone: string; whatsapp: string };
  const contacts = [
    email && { icon: <Mail className={icon} aria-hidden />, label: a.email, value: email, href: `mailto:${email}` },
    phone && { icon: <Phone className={icon} aria-hidden />, label: a.phone, value: phone, href: `tel:${phone.replace(/\s/g, "")}` },
    whatsapp && { icon: <MessageCircle className={icon} aria-hidden />, label: a.whatsapp, value: whatsapp, href: `https://wa.me/${whatsapp.replace(/\D/g, "")}` },
  ].filter(Boolean) as { icon: ReactNode; label: string; value: string; href: string }[];

  return (
    <div className="space-y-12 lg:space-y-16 lg:pb-10 lg:pt-3">
      <PageHeader title={a.title} subtitle={a.lead} />

      {/* Who we are + mission */}
      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr] lg:items-start">
        <section className="space-y-4">
          <SectionTitle>{a.whoTitle}</SectionTitle>
          {a.who.map((p, i) => (
            <p key={i} className="max-w-2xl leading-relaxed text-muted lg:text-lg">
              {p}
            </p>
          ))}
        </section>
        <section className="space-y-3 rounded-card bg-brand-soft p-6 sm:p-7">
          <Target className="size-7" aria-hidden />
          <h2 className="text-title">{a.missionTitle}</h2>
          <p className="leading-relaxed">{a.mission}</p>
        </section>
      </div>

      {/* What we offer: only what the site does today */}
      <section className="space-y-5">
        <div className="space-y-2">
          <SectionTitle>{a.offerTitle}</SectionTitle>
          <p className="max-w-2xl text-muted">{a.offerLead}</p>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {a.offers.map((item, i) => {
            const Icon = OFFER_ICONS[i] ?? Megaphone;
            return (
              <li key={item.title} className="space-y-2 rounded-card border border-line bg-surface p-5">
                <span className="flex size-10 items-center justify-center rounded-small bg-brand-soft text-brand">
                  <Icon className={icon} aria-hidden />
                </span>
                <h3 className="text-body-strong">{item.title}</h3>
                <p className="text-small leading-relaxed text-muted">{item.text}</p>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Who it is for */}
      <section className="space-y-5">
        <SectionTitle>{a.audienceTitle}</SectionTitle>
        <ul className="grid gap-4 md:grid-cols-3">
          {a.audiences.map((item, i) => {
            const Icon = AUDIENCE_ICONS[i] ?? UserRound;
            return (
              <li key={item.title} className="flex gap-4 rounded-card border border-line bg-surface p-5">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-small bg-accent-soft text-accent-ink">
                  <Icon className={icon} aria-hidden />
                </span>
                <div className="space-y-1">
                  <h3 className="text-body-strong">{item.title}</h3>
                  <p className="text-small leading-relaxed text-muted">{item.text}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Values */}
      <section className="space-y-5">
        <SectionTitle>{a.valuesTitle}</SectionTitle>
        <ul className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
          {a.values.map((item, i) => {
            const Icon = VALUE_ICONS[i] ?? Handshake;
            return (
              <li key={item.title} className="space-y-2">
                <span className="flex items-center gap-2 text-body-strong">
                  <Icon className="size-5 shrink-0 text-brand" aria-hidden />
                  {item.title}
                </span>
                <p className="text-small leading-relaxed text-muted">{item.text}</p>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Call to action: job seekers and employers */}
      <div className="grid gap-4 md:grid-cols-2">
        <section className="flex flex-col gap-3 rounded-card bg-token-surface-subtle p-6">
          <h2 className="text-title">{a.ctaSeekers.title}</h2>
          <p className="flex-1 text-muted">{a.ctaSeekers.text}</p>
          <div className="flex flex-wrap gap-2">
            <Link href={`/${lang}/register`} className={buttonClass.primary}>
              {a.ctaSeekers.register}
            </Link>
            <Link href={`/${lang}/jobs`} className={`${buttonClass.secondary} bg-background!`}>
              {a.ctaSeekers.browse}
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </section>
        <section className="flex flex-col gap-3 rounded-card bg-token-surface-subtle p-6">
          <h2 className="text-title">{a.ctaEmployers.title}</h2>
          <p className="flex-1 text-muted">{a.ctaEmployers.text}</p>
          <div className="flex flex-wrap gap-2">
            {/* Guests are sent to employer sign-up and come back to the form */}
            <Link href={`/${lang}/jobs/new`} className={buttonClass.primary}>
              {a.ctaEmployers.post}
            </Link>
            <Link href={`/${lang}/workers`} className={`${buttonClass.secondary} bg-background!`}>
              {a.ctaEmployers.workers}
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </section>
      </div>

      <section id="contact" className="scroll-mt-24 space-y-4 border-t border-line pt-8">
        <h2 className="text-heading">{a.contactTitle}</h2>
        <p className="text-muted">{a.contactLead}</p>
        {contacts.length === 0 ? (
          <p className="font-bold">{a.contactSoon}</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-3">
            {contacts.map((c) => (
              <li key={c.label}>
                <a href={c.href} className="flex items-center gap-3 rounded-control bg-token-surface-subtle p-4 hover:text-brand">
                  <span className="flex size-10 items-center justify-center rounded-small bg-brand-soft text-brand">{c.icon}</span>
                  <span className="min-w-0">
                    <span className="block text-small text-muted">{c.label}</span>
                    <span className="block truncate font-semibold">{c.value}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
