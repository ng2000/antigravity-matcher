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
 * Removes where a birth place is on the map. Coordinates and time zone are used only by the
 * calculation and are never sent to any screen, the owner's included.
 */
export function withoutCoordinates<T extends object>(row: T): Omit<T, "birthLat" | "birthLng" | "birthTz"> {
  const { birthLat: _lat, birthLng: _lng, birthTz: _tz, ...rest } = row as T & { birthLat?: unknown; birthLng?: unknown; birthTz?: unknown };
  return rest as unknown as Omit<T, "birthLat" | "birthLng" | "birthTz">;
}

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

  // Horoscope details are shown to others only if the member shares them, and the exact birth
  // time and place additionally need a match, like the birth date. The answer to the birth time
  // question and the part of the day follow the birth time: "We do not use horoscopes" and
  // "about 6 in the morning" are no more public than "06:45".
  const privileged = isOwner || isManagingBureau || isAdmin;
  const stars = publicCandidate as { shareHoroscope?: boolean } & Record<string, unknown>;
  const blank = (keys: string[]) => Object.fromEntries(keys.filter((key) => key in stars).map((key) => [key, null]));
  const afterMatch = ["birthTime", "birthPlace", "birthTimeBand", "birthTimeStatus"];
  const hiddenBirth = privileged
    ? {}
    : !stars.shareHoroscope
      ? blank(["rashi", "nakshatra", "manglik", "gotra", ...afterMatch])
      : options.hasMutualMatch
        ? {}
        : blank(afterMatch);

  return {
    ...(withoutCoordinates(publicCandidate) as typeof publicCandidate),
    ...hiddenBirth,
    // Everyone sees an age. The exact birth date needs a match, even if contact details are public.
    dateOfBirth: isOwner || isManagingBureau || isAdmin || options.hasMutualMatch ? candidate.dateOfBirth : "",
    contactPhone: contactUnlocked ? contactPhone : null,
    contactEmail: contactUnlocked ? contactEmail : null,
    contactUnlocked,
  };
}
