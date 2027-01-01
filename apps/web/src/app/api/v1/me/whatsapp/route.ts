import { endpoint, route } from "@/server/api/endpoint";
import { getMe } from "@/server/services/me";
import { ok } from "@/server/services/result";
import { saveWhatsAppNumber } from "@/server/services/whatsapp-number";

export const { GET, POST, PUT, PATCH, DELETE } = route({
  PUT: endpoint("setWhatsapp", async ({ viewer, body }) => {
    const result = await saveWhatsAppNumber(viewer, body);
    if (result.ok) return ok(await getMe(viewer.id));
    // The website's form has another name for the field
    const { whatsappNumber, ...fields } = result.fields ?? {};
    return { ...result, fields: whatsappNumber ? { ...fields, number: whatsappNumber } : fields };
  }),
});
