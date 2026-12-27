import { site } from "@/config/site";

/**
 * The Baito mark: a lowercase "b" with a dot beside it. The "b" is the job, the dot the person who takes it, one
 * step apart: the site brings the two together. The same drawing is in app/[lang]/icon.svg, apple-icon.png,
 * opengraph-image.png and favicon.ico, and in the app. Colors come from the --logo-* variables in globals.css.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className}>
      <rect width="32" height="32" rx="9" style={{ fill: "var(--logo-bg)" }} />
      <g fill="none" strokeWidth="3.6" strokeLinecap="round" style={{ stroke: "var(--logo-fg)" }}>
        <path d="M10.5 7.5v17" />
        <circle cx="16.6" cy="18.6" r="5.9" />
      </g>
      <circle cx="23.4" cy="8.4" r="2.7" style={{ fill: "var(--logo-dot)" }} />
    </svg>
  );
}

/** Mark + wordmark, for the header and footer. The name comes from site config. `narrow`: the narrowest phones get only the mark */
export function Logo({ size = "md", narrow }: { size?: "md" | "lg"; narrow?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark className={size === "lg" ? "size-10" : "size-9"} />
      <span className={`text-xl font-extrabold leading-none tracking-tight ${narrow ? "max-[359px]:hidden" : ""}`}>{site.name}</span>
    </span>
  );
}
