import { normalizePhone, type FieldErrorKey, type Me } from "@baito/contracts";
import { useState } from "react";
import type { z } from "zod";

import { ApiError } from "@/api/errors";
import { PasswordField } from "@/components/form-field";
import { useStrings } from "@/i18n";

type Contacts = { email?: string; phone: string };

const plainEmail = (email: string) => email.trim().toLowerCase();
// A number that is not finished yet is compared as it is
const plainPhone = (phone: string) => normalizePhone(phone) ?? phone.trim();

/** Would saving what is typed change the account's email or phone? The same number written differently would not */
const contactsDiffer = (typed: Contacts, me: Me) =>
  (typed.email !== undefined && plainEmail(typed.email) !== plainEmail(me.email ?? "")) ||
  plainPhone(typed.phone) !== plainPhone(me.phone ?? "");

/** The current password of a form that can change the email or phone: needed only when one of them really changes */
export function useContactPassword(typed: Contacts, me: Me) {
  const [password, setPassword] = useState("");
  // The server knows contacts that were changed elsewhere, for example on the website. Once it asked, the field stays
  const [serverAsked, setServerAsked] = useState(false);
  const asked = serverAsked || contactsDiffer(typed, me);
  return {
    asked,
    password,
    setPassword,
    /** What to send */
    currentPassword: asked ? password : undefined,
    /** The contract's rules, and that the password is not missing */
    withPassword: (schema: z.ZodType<{ currentPassword?: string }, unknown>) =>
      asked
        ? schema.refine((body) => !!body.currentPassword, {
            path: ["currentPassword"],
            message: "currentPasswordRequired" satisfies FieldErrorKey,
          })
        : schema,
    /** Notices when the server asks for the password in the answer to `request` */
    watch: async <Answer,>(request: Promise<Answer>): Promise<Answer> => {
      try {
        return await request;
      } catch (error) {
        if (error instanceof ApiError && error.fields.currentPassword) setServerAsked(true);
        throw error;
      }
    },
  };
}

type ContactPasswordFieldProps = { value: string; onChangeText: (password: string) => void; error?: string };

export function ContactPasswordField(props: ContactPasswordFieldProps) {
  const { account } = useStrings();
  return (
    <PasswordField
      label={account.currentPassword}
      hint={account.currentPasswordHint}
      {...props}
      autoComplete="current-password"
      textContentType="password"
    />
  );
}
