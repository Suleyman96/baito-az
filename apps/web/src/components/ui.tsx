import { cloneElement, useId, type ReactElement, type ReactNode } from "react";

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
  /** For rows and lists with several actions */
  small:
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-small border border-transparent bg-token-action-quiet px-4 py-1.5 text-label text-token-on-action-quiet transition hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-token-text-placeholder",
};

/** Added to a quiet button that takes something away */
export const dangerHover = "hover:border-error! hover:text-error!";

/** A job's or person's name that is a link: looks like plain text, with a touch area of 44 px that takes no extra space */
export const titleLinkClass =
  "-my-3 inline-block rounded-small py-3 hover:text-brand hover:underline focus-visible:outline-2 focus-visible:outline-accent";

/** A link on its own line, tall enough to tap */
export const linkClass =
  "inline-flex min-h-11 items-center gap-1.5 rounded-small text-label text-token-text-link underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

/** Links that switch between views of one list; the current one has aria-current */
export const pillClass =
  "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-token-surface-muted px-4.5 text-label transition hover:bg-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-[current]:bg-token-action-strong aria-[current]:text-token-on-action-strong";

/** One option of a radio group shown as buttons; the radio inside is visually hidden */
export const choiceClass =
  "flex min-h-12.5 cursor-pointer flex-col justify-center rounded-control bg-token-surface-muted px-4 py-2.5 transition hover:bg-line has-checked:bg-token-action-strong has-checked:text-token-on-action-strong has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent";

/** Panel with a message about the page or a form */
export const noticeClass = {
  error: "rounded-control bg-error-soft px-4 py-3 text-small font-semibold text-error",
  success: "rounded-control bg-success-soft px-4 py-3 text-small font-semibold text-success",
  warning: "rounded-control bg-warning-soft px-4 py-3 text-small font-semibold text-warning",
  info: "rounded-control bg-token-surface-subtle px-4 py-3 text-small text-muted",
};


const errorTextClass = "block text-small font-semibold text-error";

/** The error or, without one, the hint of a field. The control points here with aria-describedby={id}. */
export function FieldNote({ id, hint, error }: { id: string; hint?: string; error?: string }) {
  if (!error && !hint) return null;
  return (
    <p id={id} className={error ? errorTextClass : "text-small text-muted"}>
      {error ?? hint}
    </p>
  );
}

/** Marks a required field for the eye; the control's own `required` attribute tells screen readers */
export function RequiredMark() {
  return (
    <span className="text-error" aria-hidden>
      {" "}
      *
    </span>
  );
}

/**
 * Label + one control + hint or error. Clicking the label focuses the control, and the hint or error is
 * connected to it, so screen readers read it with the field. `required` only marks the label.
 */
export function Field({
  label,
  hint,
  error,
  required,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: ReactElement<{ "aria-describedby"?: string; "aria-invalid"?: boolean }>;
}) {
  const noteId = useId();
  return (
    <div className="space-y-1.5">
      <label className="block space-y-1.5">
        <span className="block text-label">
          {label}
          {required && <RequiredMark />}
        </span>
        {cloneElement(children, { "aria-describedby": error || hint ? noteId : undefined, "aria-invalid": !!error || children.props["aria-invalid"] || undefined })}
      </label>
      <FieldNote id={noteId} hint={hint} error={error} />
    </div>
  );
}

/** Several controls under one label (choices, a pair of selects), with the hint or error connected to the group */
export function FieldGroup({
  label,
  hint,
  error,
  required,
  noteId: givenId,
  className = "",
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  /** Id of the note, when a control inside points at it as well */
  noteId?: string;
  className?: string;
  children: ReactNode;
}) {
  const ownId = useId();
  const noteId = givenId ?? ownId;
  return (
    <fieldset aria-describedby={error || hint ? noteId : undefined} className={`min-w-0 space-y-1.5 ${className}`}>
      <legend className="mb-1.5 text-label">
        {label}
        {required && <RequiredMark />}
      </legend>
      {children}
      <FieldNote id={noteId} hint={hint} error={error} />
    </fieldset>
  );
}

/** A dialog's box; the page behind it is dimmed, so it needs no shadow */
export const dialogClass = "m-auto max-h-[90dvh] overflow-y-auto rounded-sheet border border-line bg-surface p-0 text-foreground backdrop:bg-black/50";

/** Rounded panel with a thin border, used for forms and lists */
export const cardClass = "rounded-card border border-line bg-surface";

/** The usual inner spacing of a card */
export const cardPadding = "p-5 sm:p-6";

/** Distance between the blocks of a page, and its top and bottom margins on wide screens */
export const pageClass = "space-y-6 lg:space-y-8 lg:pb-10 lg:pt-3";

const BADGE = {
  info: "bg-info-soft text-info",
  success: "bg-success-soft text-success",
  error: "bg-error-soft text-error",
  warning: "bg-warning-soft text-warning",
  neutral: "bg-surface-2 text-muted",
};
export type BadgeTone = keyof typeof BADGE;

/** Small colored label for a status or type */
export function Badge({ tone = "neutral", result, children }: { tone?: BadgeTone; /** Shows what an action nearby did, see keepFocus */ result?: boolean; children: ReactNode }) {
  return <span data-result={result || undefined} className={`inline-block shrink-0 rounded-small px-2.5 py-1 text-[13px] font-bold leading-4 ${BADGE[tone]}`}>{children}</span>;
}

/** What a list shows when it has nothing: a sentence and, when there is one, the next step */
export function EmptyState({ text, heading, children }: { text: string; /** It is all the page has: "job not found" */ heading?: boolean; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-4 rounded-card bg-token-surface-subtle p-5 sm:p-6">
      {heading ? <h1 className="tracking-normal! text-muted">{text}</h1> : <p className="text-muted">{text}</p>}
      {children}
    </div>
  );
}
