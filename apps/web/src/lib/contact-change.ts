import { normalizePhone, normalizeWhatsApp } from "@/lib/validation-rules";

type Contacts = { email?: string; phone?: string; whatsapp?: string };

const plainEmail = (email: string) => email.trim().toLowerCase();
// A number that is not finished yet is compared as it is
const plainPhone = (phone: string) => normalizePhone(phone) ?? phone.trim();
const plainWhatsApp = (number: string) => normalizeWhatsApp(number) ?? number.trim();

/** Would saving what is typed change the account's email, phone or WhatsApp number? The same number written differently would not. */
export function contactsDiffer(typed: Contacts, saved: Contacts): boolean {
  return (
    (typed.email !== undefined && plainEmail(typed.email) !== plainEmail(saved.email ?? "")) ||
    (typed.phone !== undefined && plainPhone(typed.phone) !== plainPhone(saved.phone ?? "")) ||
    (typed.whatsapp !== undefined && plainWhatsApp(typed.whatsapp) !== plainWhatsApp(saved.whatsapp ?? ""))
  );
}
