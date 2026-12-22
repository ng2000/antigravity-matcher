import { CandidateProfile } from "@prisma/client";

export type SanitizedCandidate = Omit<
  CandidateProfile,
  "contactPhone" | "contactEmail"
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
export function sanitizeCandidateForViewer(
  candidate: CandidateProfile,
  options: {
    viewerRole: string;
    viewerCandidateId?: string | null;
    viewerBureauId?: string | null;
    hasMutualMatch?: boolean;
  }
): SanitizedCandidate {
  const isOwner = Boolean(options.viewerCandidateId && candidate.id === options.viewerCandidateId);
  const isManagingBureau = Boolean(
    options.viewerBureauId && candidate.managedByBureauId === options.viewerBureauId
  );
  const isAdmin = options.viewerRole === "ADMIN";
  const isPublicContact = !candidate.hideContactInfo;

  const contactUnlocked =
    isOwner || isManagingBureau || isAdmin || Boolean(options.hasMutualMatch) || isPublicContact;

  return {
    ...candidate,
    contactPhone: contactUnlocked ? candidate.contactPhone : null,
    contactEmail: contactUnlocked ? candidate.contactEmail : null,
    contactUnlocked,
  };
}
