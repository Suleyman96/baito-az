import { Building2, Search } from "lucide-react";
import { ActionForm } from "@/components/forms/ActionForm";
import type { Dictionary } from "@/i18n/dictionaries";
import type { HomeChoice } from "@/lib/home-choice";
import { chooseHome } from "@/lib/home-choice-actions";

const options = (dict: Dictionary) =>
  [
    { value: "jobs", label: dict.auth.roleSeeker, hint: dict.home.choiceJobsHint, icon: Search },
    { value: "workers", label: dict.auth.roleEmployer, hint: dict.home.choiceWorkersHint, icon: Building2 },
  ] as const;

/** Asks a visitor whether they look for work or for a worker. The jobs stay below it, for those who do not answer. */
export function VisitorQuestion({ dict }: { dict: Dictionary }) {
  return (
    <ActionForm action={chooseHome} role="group" aria-label={dict.home.choiceLabel} className="grid gap-2.5 sm:grid-cols-2 lg:gap-4">
      {options(dict).map(({ value, label, hint, icon: Icon }) => (
        <button
          key={value}
          name="choice"
          value={value}
          className="flex min-h-22 items-center gap-4 rounded-card border-2 border-line bg-surface p-4 text-left transition hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent lg:p-5"
        >
          <Icon className="size-7 shrink-0 text-brand" aria-hidden />
          <span className="min-w-0">
            <span className="block text-title">{label}</span> <span className="block text-small text-muted">{hint}</span>
          </span>
        </button>
      ))}
    </ActionForm>
  );
}

/** The same choice once it is made: shows it, and changes it with one press */
export function VisitorSwitch({ current, dict }: { current: HomeChoice; dict: Dictionary }) {
  return (
    <ActionForm action={chooseHome} role="group" aria-label={dict.home.choiceLabel} className="flex flex-wrap gap-2">
      {options(dict).map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          name="choice"
          value={value}
          aria-pressed={value === current}
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-token-surface-muted px-4 text-label transition hover:bg-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-pressed:bg-token-action-strong aria-pressed:text-token-on-action-strong"
        >
          <Icon className="size-4.5" aria-hidden />
          {label}
        </button>
      ))}
    </ActionForm>
  );
}
