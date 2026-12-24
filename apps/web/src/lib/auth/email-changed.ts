import type { Email } from "@/lib/notification-email";

/** The message to an account's old email. Texts are dictionary.account.emailChangedNotice; link: where to find the site's contacts */
export function buildEmailChangedNotice(input: { to: string; name: string; link: string; t: { subject: string; text: string } }): Email {
  const fill = (s: string) => s.replaceAll("{name}", input.name).replaceAll("{link}", input.link);
  return { to: input.to, subject: fill(input.t.subject), text: fill(input.t.text) };
}
