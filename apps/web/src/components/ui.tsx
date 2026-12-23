import type { ReactNode } from "react";

// Shared look for form controls and buttons, so every form on the site matches

/** The page's width and side margins: the same in the header, content, full-width bands and footer */
export const containerClass = "mx-auto w-full max-w-7xl px-5 sm:px-8";

/** Text inputs, selects and textareas */
export const inputClass =
  "min-h-13 w-full rounded-control border border-line-strong bg-surface px-3.5 py-2.5 text-base outline-none transition placeholder:text-token-text-placeholder focus:border-accent focus:ring-4 focus:ring-accent/20 aria-invalid:border-error aria-invalid:focus:ring-error/20";

const button =
  "inline-flex min-h-12.5 items-center justify-center gap-2 rounded-control border border-transparent py-2 font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-token-text-placeholder";

export const buttonClass = {
  primary: `${button} bg-brand px-5 text-on-brand hover:bg-brand-strong`,
  secondary: `${button} bg-token-action-quiet px-4 text-token-on-action-quiet hover:border-accent hover:text-accent`,
  /** The header's main action, "post a job" */
  strong: `${button} bg-token-action-strong px-5 text-token-on-action-strong hover:bg-token-action-strong/85`,
};

/**
 * Label + control + hint or error. Clicking the label focuses the control. `required` marks the label with
 * an asterisk (the control's own `required` attribute tells screen readers).
 */
export function Field({ label, hint, error, required, children }: { label: string; hint?: string; error?: string; required?: boolean; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-label">
        {label}
        {required && (
          <span className="text-error" aria-hidden>
            {" "}
            *
          </span>
        )}
      </span>
      {children}
      {error ? (
        <span className="block text-sm font-semibold text-error">{error}</span>
      ) : (
        hint && <span className="block text-xs text-muted">{hint}</span>
      )}
    </label>
  );
}

/** Rounded panel with a thin border, used for forms and lists */
export const cardClass = "rounded-card border border-line bg-surface";
