-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "passwordHash" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'USER',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "emailVerified" BOOLEAN NOT NULL DEFAULT true,
    "phoneVerified" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BureauProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "businessName" TEXT NOT NULL,
    "licenseNumber" TEXT,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "description" TEXT,
    "contactPhone" TEXT NOT NULL,
    "contactEmail" TEXT NOT NULL,
    "approvalStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "planTier" TEXT NOT NULL DEFAULT 'AGENCY_PRO',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BureauProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CandidateProfile" (
    "id" TEXT NOT NULL,
    "profileCode" TEXT NOT NULL,
    "userId" TEXT,
    "managedByBureauId" TEXT,
    "managedByLabel" TEXT NOT NULL DEFAULT 'Self',
    "fullName" TEXT NOT NULL,
    "gender" TEXT NOT NULL,
    "dateOfBirth" TEXT NOT NULL,
    "heightCm" INTEGER NOT NULL DEFAULT 168,
    "maritalStatus" TEXT NOT NULL DEFAULT 'Never Married',
    "religion" TEXT NOT NULL,
    "community" TEXT NOT NULL,
    "motherTongue" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "country" TEXT NOT NULL DEFAULT 'India',
    "education" TEXT NOT NULL,
    "college" TEXT,
    "profession" TEXT NOT NULL,
    "company" TEXT,
    "annualIncomeLakhs" INTEGER NOT NULL DEFAULT 10,
    "familyType" TEXT NOT NULL DEFAULT 'Nuclear',
    "familyValues" TEXT NOT NULL DEFAULT 'Moderate',
    "fatherOccupation" TEXT,
    "motherOccupation" TEXT,
    "siblingsCount" INTEGER NOT NULL DEFAULT 1,
    "diet" TEXT NOT NULL DEFAULT 'Vegetarian',
    "drinking" TEXT NOT NULL DEFAULT 'No',
    "smoking" TEXT NOT NULL DEFAULT 'No',
    "about" TEXT NOT NULL,
    "hobbies" TEXT NOT NULL DEFAULT '[]',
    "photoUrl" TEXT,
    "avatarTone" TEXT NOT NULL DEFAULT '#be123c',
    "visibleToBureaus" BOOLEAN NOT NULL DEFAULT true,
    "blurPhotos" BOOLEAN NOT NULL DEFAULT false,
    "hideContactInfo" BOOLEAN NOT NULL DEFAULT true,
    "contactPhone" TEXT,
    "contactEmail" TEXT,
    "verificationStatus" TEXT NOT NULL DEFAULT 'VERIFIED',
    "profileStatus" TEXT NOT NULL DEFAULT 'ACTIVE',
    "completionScore" INTEGER NOT NULL DEFAULT 80,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CandidateProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CandidatePhoto" (
    "id" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "pathname" TEXT NOT NULL,
    "previewPath" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CandidatePhoto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PartnerPreference" (
    "id" TEXT NOT NULL,
    "label" TEXT NOT NULL DEFAULT 'My Partner Preferences',
    "candidateId" TEXT,
    "bureauId" TEXT,
    "forClientName" TEXT,
    "gender" TEXT,
    "minAge" INTEGER NOT NULL DEFAULT 22,
    "maxAge" INTEGER NOT NULL DEFAULT 35,
    "minHeightCm" INTEGER NOT NULL DEFAULT 150,
    "maxHeightCm" INTEGER NOT NULL DEFAULT 195,
    "minIncomeLakhs" INTEGER NOT NULL DEFAULT 0,
    "religions" TEXT NOT NULL DEFAULT '[]',
    "communities" TEXT NOT NULL DEFAULT '[]',
    "cities" TEXT NOT NULL DEFAULT '[]',
    "maritalStatuses" TEXT NOT NULL DEFAULT '[]',
    "educations" TEXT NOT NULL DEFAULT '[]',
    "diets" TEXT NOT NULL DEFAULT '[]',
    "mustHaveReligion" BOOLEAN NOT NULL DEFAULT false,
    "mustHaveLocation" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PartnerPreference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Interest" (
    "id" TEXT NOT NULL,
    "fromCandidateId" TEXT NOT NULL,
    "toCandidateId" TEXT NOT NULL,
    "initiatedByBureauId" TEXT,
    "note" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Interest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Shortlist" (
    "id" TEXT NOT NULL,
    "ownerCandidateId" TEXT,
    "bureauId" TEXT,
    "targetCandidateId" TEXT NOT NULL,
    "folder" TEXT NOT NULL DEFAULT 'Favorites',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Shortlist_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BureauNote" (
    "id" TEXT NOT NULL,
    "bureauId" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "pipelineStage" TEXT NOT NULL DEFAULT 'SHORTLISTED',
    "note" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BureauNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Message" (
    "id" TEXT NOT NULL,
    "fromCandidateId" TEXT NOT NULL,
    "toCandidateId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Report" (
    "id" TEXT NOT NULL,
    "reporterUserId" TEXT NOT NULL,
    "reportedCandidateId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "details" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "resolutionNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Report_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "actorUserId" TEXT,
    "actorRole" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Session_tokenHash_key" ON "Session"("tokenHash");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "BureauProfile_userId_key" ON "BureauProfile"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "CandidateProfile_profileCode_key" ON "CandidateProfile"("profileCode");

-- CreateIndex
CREATE UNIQUE INDEX "CandidateProfile_userId_key" ON "CandidateProfile"("userId");

-- CreateIndex
CREATE INDEX "CandidateProfile_gender_city_religion_community_idx" ON "CandidateProfile"("gender", "city", "religion", "community");

-- CreateIndex
CREATE INDEX "CandidateProfile_managedByBureauId_idx" ON "CandidateProfile"("managedByBureauId");

-- CreateIndex
CREATE INDEX "CandidateProfile_fullName_idx" ON "CandidateProfile"("fullName");

-- CreateIndex
CREATE UNIQUE INDEX "CandidatePhoto_pathname_key" ON "CandidatePhoto"("pathname");

-- CreateIndex
CREATE UNIQUE INDEX "CandidatePhoto_previewPath_key" ON "CandidatePhoto"("previewPath");

-- CreateIndex
CREATE INDEX "CandidatePhoto_candidateId_sortOrder_idx" ON "CandidatePhoto"("candidateId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "PartnerPreference_candidateId_key" ON "PartnerPreference"("candidateId");

-- CreateIndex
CREATE INDEX "PartnerPreference_bureauId_idx" ON "PartnerPreference"("bureauId");

-- CreateIndex
CREATE INDEX "Interest_toCandidateId_status_idx" ON "Interest"("toCandidateId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Interest_fromCandidateId_toCandidateId_key" ON "Interest"("fromCandidateId", "toCandidateId");

-- CreateIndex
CREATE INDEX "Shortlist_ownerCandidateId_idx" ON "Shortlist"("ownerCandidateId");

-- CreateIndex
CREATE INDEX "Shortlist_bureauId_idx" ON "Shortlist"("bureauId");

-- CreateIndex
CREATE UNIQUE INDEX "BureauNote_bureauId_candidateId_key" ON "BureauNote"("bureauId", "candidateId");

-- CreateIndex
CREATE INDEX "Message_fromCandidateId_toCandidateId_idx" ON "Message"("fromCandidateId", "toCandidateId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BureauProfile" ADD CONSTRAINT "BureauProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateProfile" ADD CONSTRAINT "CandidateProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateProfile" ADD CONSTRAINT "CandidateProfile_managedByBureauId_fkey" FOREIGN KEY ("managedByBureauId") REFERENCES "BureauProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidatePhoto" ADD CONSTRAINT "CandidatePhoto_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "CandidateProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PartnerPreference" ADD CONSTRAINT "PartnerPreference_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "CandidateProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PartnerPreference" ADD CONSTRAINT "PartnerPreference_bureauId_fkey" FOREIGN KEY ("bureauId") REFERENCES "BureauProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Interest" ADD CONSTRAINT "Interest_fromCandidateId_fkey" FOREIGN KEY ("fromCandidateId") REFERENCES "CandidateProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Interest" ADD CONSTRAINT "Interest_toCandidateId_fkey" FOREIGN KEY ("toCandidateId") REFERENCES "CandidateProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Interest" ADD CONSTRAINT "Interest_initiatedByBureauId_fkey" FOREIGN KEY ("initiatedByBureauId") REFERENCES "BureauProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Shortlist" ADD CONSTRAINT "Shortlist_ownerCandidateId_fkey" FOREIGN KEY ("ownerCandidateId") REFERENCES "CandidateProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Shortlist" ADD CONSTRAINT "Shortlist_bureauId_fkey" FOREIGN KEY ("bureauId") REFERENCES "BureauProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Shortlist" ADD CONSTRAINT "Shortlist_targetCandidateId_fkey" FOREIGN KEY ("targetCandidateId") REFERENCES "CandidateProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BureauNote" ADD CONSTRAINT "BureauNote_bureauId_fkey" FOREIGN KEY ("bureauId") REFERENCES "BureauProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BureauNote" ADD CONSTRAINT "BureauNote_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "CandidateProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_fromCandidateId_fkey" FOREIGN KEY ("fromCandidateId") REFERENCES "CandidateProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_toCandidateId_fkey" FOREIGN KEY ("toCandidateId") REFERENCES "CandidateProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_reporterUserId_fkey" FOREIGN KEY ("reporterUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_reportedCandidateId_fkey" FOREIGN KEY ("reportedCandidateId") REFERENCES "CandidateProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

