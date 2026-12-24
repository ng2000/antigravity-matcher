import type { Prisma } from "@prisma/client";

/**
 * The columns another person's profile is read with, on the matches list and on the full
 * profile. It is a list, not "everything", so a new column is never sent by accident.
 * userId, detailsConfirmedAt, onboardedAt and the account name are for the server: the routes
 * and sanitizeCandidateForViewer() take them off before the row is returned.
 */
export const CARD_SELECT = {
  id: true,
  userId: true,
  onboardedAt: true,
  detailsConfirmedAt: true,
  user: { select: { fullName: true, status: true } },
  profileCode: true,
  fullName: true,
  lastActiveAt: true,
  gender: true,
  dateOfBirth: true,
  heightCm: true,
  maritalStatus: true,
  children: true,
  religion: true,
  community: true,
  motherTongue: true,
  city: true,
  state: true,
  country: true,
  education: true,
  college: true,
  profession: true,
  company: true,
  annualIncomeLakhs: true,
  familyType: true,
  familyValues: true,
  fatherOccupation: true,
  motherOccupation: true,
  birthTime: true,
  birthTimeBand: true,
  birthTimeStatus: true,
  birthPlace: true,
  manglik: true,
  gotra: true,
  rashi: true,
  nakshatra: true,
  shareHoroscope: true,
  siblingsCount: true,
  diet: true,
  drinking: true,
  smoking: true,
  about: true,
  hobbies: true,
  avatarTone: true,
  blurPhotos: true,
  visibleToBureaus: true,
  verificationStatus: true,
  managedByLabel: true,
  managedByBureauId: true,
  hideContactInfo: true,
  contactPhone: true,
  contactEmail: true,
  // The bureau's contacts are only for withBureauContact(), which takes them off again.
  managedByBureau: { select: { id: true, businessName: true, city: true, approvalStatus: true, contactPhone: true, contactEmail: true } },
  photos: {
    select: { id: true, sortOrder: true, isPrimary: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  },
} satisfies Prisma.CandidateProfileSelect;

/** The columns of a full profile. The preview a member sees of their own profile reads the same ones. */
export const PROFILE_SELECT = {
  ...CARD_SELECT,
  profileStatus: true,
  managedByBureau: {
    select: { id: true, businessName: true, city: true, contactPhone: true, contactEmail: true, approvalStatus: true },
  },
} satisfies Prisma.CandidateProfileSelect;
