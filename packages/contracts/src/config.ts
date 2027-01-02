import { z } from "zod";
import { localizedTextSchema, slugSchema } from "./common";

const appVersionSchema = z.string().regex(/^\d+\.\d+\.\d+$/);
const optionGroupSchema = z.object({
  slug: slugSchema,
  name: localizedTextSchema,
  items: z.array(z.object({ slug: slugSchema, name: localizedTextSchema })),
});

/** GET /config: what the app loads at start. Changes rarely, so the app keeps the last answer for offline starts */
export const configSchema = z.object({
  /** Older app versions get 426 from every endpoint except this one */
  minAppVersion: z.object({ ios: appVersionSchema, android: appVersionSchema }),
  /** In display order. Names are translated in packages/i18n by slug */
  categories: z.array(z.object({ slug: slugSchema, jobCount: z.number().int().nonnegative() })),
  /** Every city and district, in Azerbaijani alphabetical order. `name` is for slugs without a translation */
  districts: z.array(
    z.object({
      slug: slugSchema,
      name: z.string(),
      center: z.object({ latitude: z.number(), longitude: z.number() }).nullable(),
    }),
  ),
  professionGroups: z.array(optionGroupSchema),
  skillGroups: z.array(optionGroupSchema),
  /**
   * How to get a code: the user sends `messages[language]` to this WhatsApp number ("+…"), and the answer has a code for
   * `codeMinutes`. null: not offered
   */
  whatsapp: z.object({ number: z.string(), messages: localizedTextSchema, codeMinutes: z.number().int().positive() }).nullable(),
});
export type Config = z.output<typeof configSchema>;

/** GET /districts/{slug}/locations: the town first, then settlements and villages */
export const locationsSchema = z.object({
  items: z.array(
    z.object({
      id: z.number().int().positive(),
      name: z.string(),
      /** Where a map for choosing a point can start; null when it is not known. The default is for answers kept from before this field */
      center: z.object({ latitude: z.number(), longitude: z.number() }).nullable().default(null),
    }),
  ),
});
export type Locations = z.output<typeof locationsSchema>;
