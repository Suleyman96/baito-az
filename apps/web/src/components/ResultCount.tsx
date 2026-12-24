"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { announce } from "@/lib/announce";

/** The search whose number of results was last on the page */
let last = { page: "", search: "" };

/** A search page's number of results. A new search on the same page has no new title, so its number is spoken. */
export function ResultCount({ text }: { text: string }) {
  const page = usePathname();
  const search = useSearchParams().toString();
  useEffect(() => {
    if (last.page === page && last.search !== search) announce(text);
    last = { page, search };
  }, [page, search, text]);
  return text;
}
