-- Jobs without a point get the centre of their village or town, else of their district, as pickJobPosition
-- (src/lib/geo.ts) does. Pins and company points stay. Jobs of deleted accounts stay without a point
UPDATE "Job" j
SET "latitude" = COALESCE(l."latitude", d."latitude"),
    "longitude" = COALESCE(l."longitude", d."longitude"),
    "geoSource" = 'PLACE',
    "geoExact" = false
FROM "Location" l, "District" d, "Company" c, "User" u
WHERE l."id" = j."locationId" AND d."id" = l."districtId" AND c."id" = j."companyId" AND u."id" = c."ownerId"
  AND (j."geoSource" IS NULL OR j."geoSource" = 'PLACE')
  AND u."deletedAt" IS NULL
  AND COALESCE(l."latitude", d."latitude") IS NOT NULL;
