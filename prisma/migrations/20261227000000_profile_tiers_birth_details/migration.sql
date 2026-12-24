-- Profile tiers and birth details. Additive only: new columns and new defaults for new rows.

-- The answer to "Do you know the time of birth?" (EXACT, ROUGH, NOT_USED or the "not known"
-- value; empty means not asked yet), the part of the day for a rough time, where the birth
-- place is on the map, the answer about children, and when the facts were confirmed.
ALTER TABLE "CandidateProfile"
  ADD COLUMN "birthTimeStatus" TEXT,
  ADD COLUMN "birthTimeBand" TEXT,
  ADD COLUMN "birthLat" DOUBLE PRECISION,
  ADD COLUMN "birthLng" DOUBLE PRECISION,
  ADD COLUMN "birthTz" TEXT,
  ADD COLUMN "children" TEXT,
  ADD COLUMN "detailsConfirmedAt" TIMESTAMP(3);

-- No default may state a fact about a person. A new row starts with "not answered" everywhere
-- (height 0, brothers and sisters -1, empty text), hidden from bureaus, and waiting for review.
-- These statements change what new rows get. They do not touch existing rows.
ALTER TABLE "CandidateProfile"
  ALTER COLUMN "heightCm" SET DEFAULT 0,
  ALTER COLUMN "maritalStatus" SET DEFAULT '',
  ALTER COLUMN "familyType" SET DEFAULT '',
  ALTER COLUMN "familyValues" SET DEFAULT '',
  ALTER COLUMN "siblingsCount" SET DEFAULT -1,
  ALTER COLUMN "diet" SET DEFAULT '',
  ALTER COLUMN "drinking" SET DEFAULT '',
  ALTER COLUMN "smoking" SET DEFAULT '',
  ALTER COLUMN "annualIncomeLakhs" SET DEFAULT 0,
  ALTER COLUMN "visibleToBureaus" SET DEFAULT false,
  ALTER COLUMN "verificationStatus" SET DEFAULT 'PENDING',
  ALTER COLUMN "completionScore" SET DEFAULT 0;

-- A stored birth time means the question was answered. A stored place alone does not:
-- those members are asked (section 7.3).
UPDATE "CandidateProfile" SET "birthTimeStatus" = 'EXACT' WHERE "birthTime" IS NOT NULL;

-- Bureau clients (every value was chosen by the bureau) and demonstration members are confirmed.
-- Demonstration rows are matched exactly: their code is SUT-D plus four digits AND their account
-- email ends in @demo.sutra.example. A real member's code is SUT- plus eight hexadecimal characters,
-- and one in sixteen of those begins with SUT-D, so a prefix match must never be used here.
UPDATE "CandidateProfile" c SET "detailsConfirmedAt" = c."createdAt"
WHERE c."userId" IS NULL
   OR (c."profileCode" ~ '^SUT-D[0-9]{4}$'
       AND c."userId" IN (SELECT u."id" FROM "User" u WHERE u."email" LIKE '%@demo.sutra.example'));

-- Members who signed up but never finished are invisible. A value becomes "not answered" only
-- where it still holds its old default. Anything they chose and saved is kept.
UPDATE "CandidateProfile"
SET "heightCm" = CASE
      WHEN "heightCm" = 168 THEN 0
      WHEN "gender" = 'Male' AND "heightCm" IN (170, 175) THEN 0
      WHEN "gender" = 'Female' AND "heightCm" IN (160, 163) THEN 0
      ELSE "heightCm" END,
    "maritalStatus" = CASE WHEN "maritalStatus" = 'Never Married' THEN '' ELSE "maritalStatus" END,
    "familyType" = CASE WHEN "familyType" = 'Nuclear' THEN '' ELSE "familyType" END,
    "familyValues" = CASE WHEN "familyValues" = 'Moderate' THEN '' ELSE "familyValues" END,
    "siblingsCount" = CASE WHEN "siblingsCount" = 1 THEN -1 ELSE "siblingsCount" END,
    "diet" = CASE WHEN "diet" = 'Vegetarian' THEN '' ELSE "diet" END,
    "drinking" = CASE WHEN "drinking" = 'No' THEN '' ELSE "drinking" END,
    "smoking" = CASE WHEN "smoking" = 'No' THEN '' ELSE "smoking" END,
    "visibleToBureaus" = false
WHERE "onboardedAt" IS NULL AND "userId" IS NOT NULL;
