import { ArrowRight, Search } from "lucide-react";
import type { Dictionary } from "@/i18n/dictionaries";

/** The big search field with its submit button inside. Goes in a GET form, so it works without JavaScript. */
export function SearchField({ dict, defaultValue, placeholder = dict.home.searchPlaceholder, label = dict.home.searchPlaceholder }: { dict: Dictionary; defaultValue?: string; placeholder?: string; label?: string }) {
  return (
    <div className="flex h-14.5 w-full min-w-0 items-center gap-2 rounded-control bg-token-surface-muted pr-1.5 has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-accent lg:h-16 lg:rounded-card lg:pr-2">
      <label className="flex h-full min-w-0 flex-1 cursor-text items-center gap-3 pl-4 lg:gap-3.5 lg:pl-5">
        <Search className="size-5.5 shrink-0 lg:size-6" aria-hidden />
        <input
          type="search"
          name="q"
          defaultValue={defaultValue}
          maxLength={100}
          placeholder={placeholder}
          aria-label={label}
          className="h-full min-w-0 flex-1 bg-transparent text-base text-ellipsis outline-none placeholder:text-token-text-placeholder lg:text-lg"
        />
      </label>
      <button
        type="submit"
        className="flex size-11.5 shrink-0 items-center justify-center rounded-control bg-brand font-bold text-on-brand transition hover:bg-brand-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent lg:h-12 lg:w-auto lg:px-7"
      >
        <ArrowRight className="size-5 lg:hidden" aria-hidden />
        <span className="sr-only lg:not-sr-only">{dict.home.search}</span>
      </button>
    </div>
  );
}
