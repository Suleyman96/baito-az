-- The new type is about an offer. A migration of its own: a new enum value cannot be named in the one that adds it
ALTER TABLE "Notification" DROP CONSTRAINT "Notification_target";
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_target" CHECK (
  num_nonnulls("applicationId", "offerId", "jobId") = 1
  AND CASE
    WHEN "type" IN ('NEW_APPLICATION', 'APPLICATION_STATUS', 'APPLICATION_WITHDRAWN') THEN "applicationId" IS NOT NULL
    WHEN "type" IN ('NEW_OFFER', 'OFFER_REPLY', 'OFFER_CANCELLED') THEN "offerId" IS NOT NULL
    ELSE "jobId" IS NOT NULL
  END
);
