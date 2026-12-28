"use client";

import { useRef, useSyncExternalStore } from "react";
import { Field, inputClass } from "@/components/ui";
import type { Dictionary } from "@/i18n/dictionaries";
import { contactsDiffer } from "@/lib/contact-change";

/** The form's fields named "email", "phone" and "whatsappNumber", as they are now. A form without one of them leaves it out */
function typedContacts(form: HTMLFormElement) {
  const value = (name: string) => {
    const field = form.elements.namedItem(name);
    return field instanceof HTMLInputElement ? field.value : undefined;
  };
  return { email: value("email"), phone: value("phone"), whatsapp: value("whatsappNumber") };
}

/**
 * The current password, asked for only while the form's email, phone or WhatsApp number differs from the account's (`saved`). It looks at
 * the fields themselves, so it also sees what was typed before the page's scripts started. With an `error` it always
 * shows: then the server asks, for example because the contacts were changed in another window.
 */
export function ContactPasswordField({ dict, saved, error }: { dict: Dictionary; saved: { email?: string; phone?: string; whatsapp?: string }; error?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const differs = useSyncExternalStore(
    (onChange) => {
      const form = box.current?.closest("form");
      form?.addEventListener("input", onChange);
      return () => form?.removeEventListener("input", onChange);
    },
    () => {
      const form = box.current?.closest("form");
      return !!form && contactsDiffer(typedContacts(form), saved);
    },
    () => false,
  );
  const asked = differs || !!error;

  return (
    <div ref={box} hidden={!asked}>
      {asked && (
        <Field label={dict.account.currentPassword} hint={dict.account.contactPasswordHint} error={error} required={differs}>
          <input
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            required={differs}
            data-required={dict.auth.errors.currentPasswordRequired}
            className={inputClass}
          />
        </Field>
      )}
    </div>
  );
}
