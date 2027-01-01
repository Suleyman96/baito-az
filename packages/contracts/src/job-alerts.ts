import { z } from "zod";
import { idSchema, slugSchema } from "./common";

/** The user hears about new jobs of this district and category; null = any */
export const jobAlertSchema = z.object({ id: idSchema, district: slugSchema.nullable(), category: slugSchema.nullable() });
export type JobAlert = z.output<typeof jobAlertSchema>;

/** max: how many a user can have */
export const jobAlertsSchema = z.object({ items: z.array(jobAlertSchema), max: z.number().int().positive() });
export type JobAlerts = z.output<typeof jobAlertsSchema>;

export const jobAlertBodySchema = z.object({ district: slugSchema.nullable(), category: slugSchema.nullable() });
export type JobAlertBody = z.input<typeof jobAlertBodySchema>;
