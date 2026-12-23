-- Horoscope details are private unless the member chooses to share them.
ALTER TABLE "CandidateProfile" ADD COLUMN "shareHoroscope" BOOLEAN NOT NULL DEFAULT false;
