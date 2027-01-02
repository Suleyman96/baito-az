import {
  acceptedWorkSchema,
  applicationSchema,
  endpoints,
  jobContactSchema,
  jobDetailSchema,
  jobSummarySchema,
  notificationSchema,
  notificationsPageSchema,
  offerSchema,
  pageOf,
  sentOfferSchema,
  type EndpointKey,
  type ResponseOf,
  workerOffersSchema,
  workItemSchema,
  workPageSchema,
} from "@baito/contracts";
import { z } from "zod";

/**
 * An old version of the app meets statuses that were added after it. With the contract's fixed list one such
 * application would make the whole answer unreadable, so any text is accepted here and the screens show a general
 * status for what they do not know (src/applications/status.ts, src/offers/status.ts).
 */
const status = z.string();

/** The same for a way of contact that was added later */
const contact = jobContactSchema.catch({ method: "SITE_ONLY", phone: null });

const ownApplicationSchema = applicationSchema.extend({ status, work: acceptedWorkSchema.extend({ contact }).nullable() });
export type OwnApplication = z.output<typeof ownApplicationSchema>;

const jobSchema = jobDetailSchema.extend({
  contact,
  myApplication: jobDetailSchema.shape.myApplication.unwrap().extend({ status }).nullable(),
});
export type Job = z.output<typeof jobSchema>;

const receivedOfferSchema = offerSchema.extend({ status });
export type ReceivedOffer = z.output<typeof receivedOfferSchema>;

const ownSentOfferSchema = sentOfferSchema.extend({ status, job: jobSummarySchema.extend({ status }).nullable() });
export type OwnSentOffer = z.output<typeof ownSentOfferSchema>;

const ownNotificationSchema = notificationSchema.extend({
  application: notificationSchema.shape.application.unwrap().extend({ status }).nullable(),
  offer: notificationSchema.shape.offer.unwrap().extend({ status }).nullable(),
});
export type OwnNotification = z.output<typeof ownNotificationSchema>;

const ownWorkSchema = workItemSchema.extend({ contact: contact.nullable() });
export type OwnWork = z.output<typeof ownWorkSchema>;

/** Used instead of the contract's own. Every endpoint that answers with an application or an offer belongs here */
const tolerantSchemas = {
  getJob: jobSchema,
  apply: ownApplicationSchema,
  withdrawApplication: ownApplicationSchema,
  getMyApplications: pageOf(ownApplicationSchema),
  getOffers: pageOf(receivedOfferSchema),
  replyToOffer: receivedOfferSchema,
  cancelOffer: receivedOfferSchema,
  getWorkerOffers: workerOffersSchema.extend({ offers: z.array(ownSentOfferSchema) }),
  sendOffer: ownSentOfferSchema,
  getSentOffers: pageOf(ownSentOfferSchema),
  cancelSentOffer: ownSentOfferSchema,
  getWork: workPageSchema.extend({ items: z.array(ownWorkSchema) }),
  getNotifications: notificationsPageSchema.extend({ items: z.array(ownNotificationSchema) }),
};
type TolerantKey = keyof typeof tolerantSchemas;

/** What a request gives: the contract's answer, except where the app accepts more */
export type AnswerOf<Key extends EndpointKey> = Key extends TolerantKey
  ? z.output<(typeof tolerantSchemas)[Key]>
  : ResponseOf<Key>;

/** null for answers without content, and for files */
export const responseSchema = (key: EndpointKey): z.ZodType | null =>
  Object.hasOwn(tolerantSchemas, key) ? tolerantSchemas[key as TolerantKey] : endpoints[key].response;
