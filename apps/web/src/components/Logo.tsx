import { site } from "@/config/site";

/**
 * The Baito.az mark: a map pin, for work close to home. The same drawing is in app/[lang]/icon.svg,
 * apple-icon.png and favicon.ico. Colors come from the --logo-* variables in globals.css.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className}>
      <rect width="32" height="32" rx="10" style={{ fill: "var(--logo-bg)" }} />
      <path d="M16 25s-6-5.6-6-10.3a6 6 0 0 1 12 0C22 19.4 16 25 16 25z" style={{ fill: "var(--logo-fg)" }} />
      <circle cx="16" cy="14.6" r="2.3" style={{ fill: "var(--logo-bg)" }} />
    </svg>
  );
}

/**
 * Mark + wordmark ("baito" and an accent ".az"), for the header; `onDark` for the dark footer.
 * The name comes from site config, shown in lower case, so a rename stays in one place.
 */
export function Logo({ size = "md", onDark = false }: { size?: "md" | "lg"; onDark?: boolean }) {
  const dot = site.name.lastIndexOf(".");
  const [word, domain] = dot > 0 ? [site.name.slice(0, dot), site.name.slice(dot)] : [site.name, ""];
  return (
    <span className={`flex items-center gap-2 ${onDark ? "logo-on-dark" : ""}`}>
      <LogoMark className={size === "lg" ? "size-9" : "size-7"} />
      <span className="text-2xl font-extrabold lowercase leading-none tracking-[-0.04em]">
        {word}
        {domain && <span style={{ color: "var(--logo-domain)" }}>{domain}</span>}
      </span>
    </span>
  );
}
