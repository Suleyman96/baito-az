import { z } from "zod";
import { companySummarySchema, idSchema, pageOf, positionSchema, ratingSchema, slugSchema, socialLinkSchema } from "./common";
import { receivedReviewSchema } from "./reviews";

export const companyCardSchema = companySummarySchema.extend({
  description: z.string().nullable(),
  jobCount: z.number().int().nonnegative(),
  /** Where it hires now */
  districts: z.array(slugSchema),
  rating: ratingSchema,
});
export type CompanyCard = z.output<typeof companyCardSchema>;

/** Companies with at least one listed job, most jobs first */
export const companiesPageSchema = pageOf(companyCardSchema);
export type CompaniesPage = z.output<typeof companiesPageSchema>;

/** The company's jobs are at GET /jobs?companyId= */
export const companyDetailSchema = companyCardSchema.extend({
  /** User id of the owner, for reports */
  ownerId: idSchema,
  phone: z.string().nullable(),
  /** null for a private person, except for themselves and admins on the website */
  address: z.string().nullable(),
  position: positionSchema.nullable(),
  socialLinks: z.array(socialLinkSchema),
  /** The newest 20; rating.count is the total */
  reviews: z.array(receivedReviewSchema),
});
export type CompanyDetail = z.output<typeof companyDetailSchema>;
