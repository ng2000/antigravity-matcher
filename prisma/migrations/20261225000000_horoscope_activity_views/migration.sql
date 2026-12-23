-- Optional horoscope details on profiles.
ALTER TABLE "CandidateProfile" ADD COLUMN "birthTime" TEXT,
ADD COLUMN "birthPlace" TEXT,
ADD COLUMN "manglik" TEXT,
ADD COLUMN "gotra" TEXT,
ADD COLUMN "rashi" TEXT,
ADD COLUMN "nakshatra" TEXT;

-- When the member last used the app.
ALTER TABLE "CandidateProfile" ADD COLUMN "lastActiveAt" TIMESTAMP(3);

-- Who opened whose profile.
CREATE TABLE "ProfileView" (
    "id" TEXT NOT NULL,
    "viewerId" TEXT NOT NULL,
    "viewedId" TEXT NOT NULL,
    "viewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProfileView_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ProfileView_viewerId_viewedId_key" ON "ProfileView"("viewerId", "viewedId");
CREATE INDEX "ProfileView_viewedId_viewedAt_idx" ON "ProfileView"("viewedId", "viewedAt");
ALTER TABLE "ProfileView" ADD CONSTRAINT "ProfileView_viewerId_fkey" FOREIGN KEY ("viewerId") REFERENCES "CandidateProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProfileView" ADD CONSTRAINT "ProfileView_viewedId_fkey" FOREIGN KEY ("viewedId") REFERENCES "CandidateProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Same rule as every other table: no access through Supabase's REST API.
ALTER TABLE "ProfileView" ENABLE ROW LEVEL SECURITY;
