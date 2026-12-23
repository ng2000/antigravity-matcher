import { CandidateProfile } from "@prisma/client";

type CandidatePrivacyFields = Pick<
  CandidateProfile,
  "id" | "dateOfBirth" | "managedByBureauId" | "hideContactInfo" | "contactPhone" | "contactEmail"
>;

export type SanitizedCandidate<T extends CandidatePrivacyFields = CandidateProfile> = Omit<
  T,
  "hideContactInfo" | "contactPhone" | "contactEmail"
> & {
  contactPhone: string | null;
  contactEmail: string | null;
  contactUnlocked: boolean;
};

/**
 * Strips private contact info unless the viewer is:
 *  - the owner of the profile,
 *  - the managing marriage bureau,
 *  - a platform admin, or
 *  - explicitly unlocked (e.g. mutual match / contact opt-in).
 */
export function sanitizeCandidateForViewer<T extends CandidatePrivacyFields>(
  candidate: T,
  options: {
    viewerRole: string;
    viewerCandidateId?: string | null;
    viewerBureauId?: string | null;
    hasMutualMatch?: boolean;
  }
): SanitizedCandidate<T> {
  const { hideContactInfo, contactPhone, contactEmail, ...publicCandidate } = candidate;
  const isOwner = Boolean(options.viewerCandidateId && candidate.id === options.viewerCandidateId);
  const isManagingBureau = Boolean(
    options.viewerBureauId && candidate.managedByBureauId === options.viewerBureauId
  );
  const isAdmin = options.viewerRole === "ADMIN";
  const isPublicContact = !hideContactInfo;

  const contactUnlocked =
    isOwner || isManagingBureau || isAdmin || Boolean(options.hasMutualMatch) || isPublicContact;

  // Exact birth details are as private as the birth date: they need a match.
  const seesBirth = isOwner || isManagingBureau || isAdmin || Boolean(options.hasMutualMatch);
  const birth = publicCandidate as { birthTime?: string | null; birthPlace?: string | null };
  const hiddenBirth = seesBirth ? {} : { ...("birthTime" in birth ? { birthTime: null } : {}), ...("birthPlace" in birth ? { birthPlace: null } : {}) };

  return {
    ...publicCandidate,
    ...hiddenBirth,
    // Everyone sees an age. The exact birth date needs a match, even if contact details are public.
    dateOfBirth: isOwner || isManagingBureau || isAdmin || options.hasMutualMatch ? candidate.dateOfBirth : "",
    contactPhone: contactUnlocked ? contactPhone : null,
    contactEmail: contactUnlocked ? contactEmail : null,
    contactUnlocked,
  };
}
