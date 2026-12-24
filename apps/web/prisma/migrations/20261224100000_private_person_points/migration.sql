-- A private person (a company row without a name key) may work from home, so only an approximate point
-- of them is kept. Points saved before this rule are rounded; the exact ones are gone afterwards.
UPDATE "Company"
SET "latitude" = round("latitude"::numeric, 2), "longitude" = round("longitude"::numeric, 2)
WHERE "nameKey" IS NULL AND "latitude" IS NOT NULL;

UPDATE "Job" j
SET "latitude" = round(j."latitude"::numeric, 2), "longitude" = round(j."longitude"::numeric, 2), "geoExact" = false
FROM "Company" c
WHERE c."id" = j."companyId" AND c."nameKey" IS NULL AND j."geoExact";

-- Checked by the database too (same rounding as approximatePoint in src/lib/geo.ts)
ALTER TABLE "Company" ADD CONSTRAINT "Company_private_point_rounded" CHECK (
  "nameKey" IS NOT NULL
  OR ("latitude"::numeric = round("latitude"::numeric, 2) AND "longitude"::numeric = round("longitude"::numeric, 2))
);
