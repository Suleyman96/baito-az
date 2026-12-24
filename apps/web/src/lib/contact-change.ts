import { normalizePhone } from "@/lib/validation-rules";

type Contacts = { email?: string; phone?: string };

const plainEmail = (email: string) => email.trim().toLowerCase();
// A number that is not finished yet is compared as it is
const plainPhone = (phone: string) => normalizePhone(phone) ?? phone.trim();

/** Would saving what is typed change the account's email or phone? The same number written differently would not. */
export function contactsDiffer(typed: Contacts, saved: Contacts): boolean {
  return (
    (typed.email !== undefined && plainEmail(typed.email) !== plainEmail(saved.email ?? "")) ||
    (typed.phone !== undefined && plainPhone(typed.phone) !== plainPhone(saved.phone ?? ""))
  );
}
