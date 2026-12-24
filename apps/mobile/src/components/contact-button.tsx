import type { JobContact } from "@baito/contracts";
import { Linking } from "react-native";

import { fill, useStrings } from "@/i18n";

import { Button } from "./button";

/** Calls the employer or opens the chat. Nothing when they take applications only */
export function ContactButton({ contact }: { contact: JobContact }) {
  const strings = useStrings();
  if (contact.method === "SITE_ONLY") return null;
  const { label, url } =
    contact.method === "WHATSAPP"
      ? { label: strings.job.whatsapp, url: contact.url }
      : { label: strings.job.call, url: `tel:${contact.phone}` };
  return <Button variant="quiet" label={fill(label, { phone: contact.phone })} onPress={() => Linking.openURL(url)} />;
}
