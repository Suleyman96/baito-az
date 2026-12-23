import Link from "next/link";
import type { Dictionary } from "@/i18n/dictionaries";
import { buttonClass } from "./ui";

/** Previous / next under a list; nothing for a single page. */
export function Pagination({ dict, page, pageCount, href }: { dict: Dictionary; page: number; pageCount: number; href: (page: number) => string }) {
  if (pageCount <= 1) return null;
  return (
    <nav aria-label={dict.home.pages} className="flex items-center justify-center gap-3 pt-4">
      {page > 1 && (
        <Link href={href(page - 1)} className={buttonClass.secondary}>
          {dict.home.prev}
        </Link>
      )}
      <span className="text-small text-muted">
        {page} / {pageCount}
      </span>
      {page < pageCount && (
        <Link href={href(page + 1)} className={buttonClass.secondary}>
          {dict.home.next}
        </Link>
      )}
    </nav>
  );
}
