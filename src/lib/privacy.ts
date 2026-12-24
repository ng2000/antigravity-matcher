import { CandidateProfile } from "@prisma/client";
import { RELATION_WORD } from "./constants";
import { shownCommunity, withoutUnconfirmedDefaults } from "./profile-tiers";

type CandidatePrivacyFields = Pick<
  CandidateProfile,
  "id" | "dateOfBirth" | "managedByBureauId" | "hideContactInfo" | "contactPhone" | "contactEmail"
>;

export type SanitizedCandidate<T extends CandidatePrivacyFields = CandidateProfile> = Omit<
  T,
  "hideContactInfo" | "contactPhone" | "contactEmail" | "birthLat" | "birthLng" | "birthTz" | "detailsConfirmedAt" | "userId"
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

export interface ContactPerson {
  name: string;
  relation: string;
}

/**
 * The person who made a profile for someone else, to greet by name after a match. Public contact
 * details do not show it: only a matched viewer, the owner, the managing bureau or an
 * administrator gets it.
 */
export function contactPersonFor(
  profile: { managedByLabel?: string | null; fullName: string },
  accountName: string | null | undefined,
  viewer: { matched: boolean; privileged: boolean }
): ContactPerson | null {
  if (!viewer.matched && !viewer.privileged) return null;
  const label = (profile.managedByLabel ?? "").trim();
  if (!label || label === "Self" || label === "Bureau") return null;
  const name = (accountName ?? "").trim();
  const plain = (value: string) => value.toLowerCase().replace(/\s+/g, "");
  if (!name || plain(name) === plain(profile.fullName)) return null;
  return { name, relation: RELATION_WORD[label] ?? label.toLowerCase() };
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
  const isOwnRow = Boolean(options.viewerCandidateId && candidate.id === options.viewerCandidateId);
  const privileged =
    isOwnRow ||
    Boolean(options.viewerBureauId && candidate.managedByBureauId === options.viewerBureauId) ||
    options.viewerRole === "ADMIN";
  // Others do not see defaults nobody chose. A row selected without the three ownership columns
  // is left as it is, so every caller selects them.
  const shown = privileged
    ? candidate
    : (withoutUnconfirmedDefaults(candidate as unknown as Parameters<typeof withoutUnconfirmedDefaults>[0]) as unknown as T);
  const {
    hideContactInfo, contactPhone, contactEmail,
    detailsConfirmedAt: _confirmed, userId: _userId,
    ...publicCandidate
  } = shown as T & { detailsConfirmedAt?: unknown; userId?: unknown };
  const contactUnlocked = privileged || Boolean(options.hasMutualMatch) || !hideContactInfo;

  // Horoscope details are shown to others only if the member shares them, and the exact birth
  // time and place additionally need a match, like the birth date. The answer to the birth time
  // question and the part of the day follow the birth time: "We do not use horoscopes" and
  // "about 6 in the morning" are no more public than "06:45".
  // Until the birth question is answered, rashi, nakshatra and manglik may have been typed, so
  // others see none of them whatever the sharing switch says.
  const stars = publicCandidate as { shareHoroscope?: boolean; birthTimeStatus?: string | null } & Record<string, unknown>;
  const blank = (keys: string[]) => Object.fromEntries(keys.filter((key) => key in stars).map((key) => [key, null]));
  const afterMatch = ["birthTime", "birthPlace", "birthTimeBand", "birthTimeStatus"];
  const hiddenBirth = privileged
    ? {}
    : !stars.shareHoroscope || stars.birthTimeStatus === "NOT_USED"
      ? blank(["rashi", "nakshatra", "manglik", "gotra", ...afterMatch])
      : {
          ...(options.hasMutualMatch ? {} : blank(afterMatch)),
          ...(stars.birthTimeStatus ? {} : blank(["rashi", "nakshatra", "manglik"])),
        };

  return {
    ...(withoutCoordinates(publicCandidate) as unknown as T),
    ...hiddenBirth,
    // "Prefer not to say" is the member's own answer; others see no community.
    ...(!privileged && "community" in stars ? { community: shownCommunity(stars.community as string | null) } : {}),
    // Everyone sees an age. The exact birth date needs a match, even if contact details are public.
    dateOfBirth: privileged || options.hasMutualMatch ? candidate.dateOfBirth : "",
    contactPhone: contactUnlocked ? contactPhone : null,
    contactEmail: contactUnlocked ? contactEmail : null,
    contactUnlocked,
  } as SanitizedCandidate<T>;
}
