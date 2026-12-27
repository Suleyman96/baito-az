import "server-only";
import { readWhatsAppSettings } from "@/lib/whatsapp";

/** null: WhatsApp is not set up, and the site does not offer it */
export const whatsApp = readWhatsAppSettings(process.env);
