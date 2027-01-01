import type { ApplicationStatus } from "@/generated/prisma/enums";

/**
 * Notification.sendKey: names the event, so the same event never notifies twice.
 * The new_data_model migration writes the first key in SQL; keep the two in step.
 */
export const notificationKey = {
  newApplication: (applicationId: string) => `NEW_APPLICATION:${applicationId}`,
  /** Applying again deletes the notifications of the application, so the next withdrawal has its own */
  applicationWithdrawn: (applicationId: string) => `APPLICATION_WITHDRAWN:${applicationId}`,
  /**
   * One message per answer: "accepted" after "reviewed" is news, "accepted" again is not. A new answer deletes the
   * notification of the one before, so going back to it is news again
   */
  applicationStatus: (applicationId: string, status: ApplicationStatus) => `APPLICATION_STATUS:${applicationId}:${status}`,
  newOffer: (offerId: string) => `NEW_OFFER:${offerId}`,
  /** A reactivated job can be archived again, so not the job's own id */
  jobArchived: (archiveNoticeId: string) => `JOB_ARCHIVED:${archiveNoticeId}`,
  /** Only the newest review of a job keeps its notification, so the next one can use the key again */
  jobReviewed: (jobId: string) => `JOB_REVIEWED:${jobId}`,
  /** Once per application, also when the job is opened and closed again */
  jobClosed: (applicationId: string) => `JOB_CLOSED:${applicationId}`,
  offerCancelled: (offerId: string) => `OFFER_CANCELLED:${offerId}`,
  /** Once per job and person, also when it is edited and approved again */
  newJob: (jobId: string, userId: string) => `NEW_JOB:${jobId}:${userId}`,
  offerReply: (offerId: string) => `OFFER_REPLY:${offerId}`,
};
