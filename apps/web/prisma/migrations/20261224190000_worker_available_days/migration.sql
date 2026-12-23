-- Work profiles whose days say something else than their two older answers: those answers are what the person chose
-- on the website. A half of the week that already fits keeps its exact days. The day a profile was last edited stays.
UPDATE "WorkerProfile" AS p
SET "availableDays" = fixed.days
FROM (
  SELECT
    "id",
    (CASE
      WHEN NOT "availableWeekdays" THEN ARRAY[]::"Weekday"[]
      WHEN "availableDays" && ARRAY['MON', 'TUE', 'WED', 'THU', 'FRI']::"Weekday"[]
        THEN ARRAY(SELECT day FROM unnest(ARRAY['MON', 'TUE', 'WED', 'THU', 'FRI']::"Weekday"[]) AS day WHERE day = ANY ("availableDays"))
      ELSE ARRAY['MON', 'TUE', 'WED', 'THU', 'FRI']::"Weekday"[]
    END)
    || (CASE
      WHEN NOT "availableWeekends" THEN ARRAY[]::"Weekday"[]
      WHEN "availableDays" && ARRAY['SAT', 'SUN']::"Weekday"[]
        THEN ARRAY(SELECT day FROM unnest(ARRAY['SAT', 'SUN']::"Weekday"[]) AS day WHERE day = ANY ("availableDays"))
      ELSE ARRAY['SAT', 'SUN']::"Weekday"[]
    END) AS days
  FROM "WorkerProfile"
) AS fixed
WHERE p."id" = fixed."id" AND p."availableDays" IS DISTINCT FROM fixed.days;
