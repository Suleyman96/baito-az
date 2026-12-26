import Link from "next/link";

/** A home page section's name with a link to the whole list. */
export function SectionHeading({ title, href, seeAll }: { title: string; href: string; seeAll: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <h2 className="text-title lg:text-heading">{title}</h2>
      {/* The section's name tells screen readers which of the page's "See all" links this is */}
      <Link href={href} aria-label={`${seeAll}: ${title}`} className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-end rounded-small text-label text-brand hover:underline focus-visible:outline-2 focus-visible:outline-accent">
        {seeAll}
      </Link>
    </div>
  );
}
