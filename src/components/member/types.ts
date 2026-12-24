import type { HoroscopeResult } from "@/lib/birth";
import type { BiodataCandidate } from "../BiodataModal";
import type { PhotoReference } from "../PhotoGallery";

/** Who made a profile for someone else. Sent only after a match. */
export type ContactPerson = { name: string; relation: string };

/** What the starting preference was made from, as the reply to "Show my profile" gives it. */
export interface Started {
  gender: string;
  minAge: number;
  maxAge: number;
  religion: string | null;
  community: string | null;
  city: string | null;
}

export type InterestLink = { id: string; status: string; direction: "sent" | "received" };

export interface Candidate extends BiodataCandidate {
  age: number;
  matchScore: number;
  criteria: { key: string; label: string; value: string; met: boolean }[];
  /** Guna milan with the viewer; present only when both people share their horoscope. */
  guna?: { total: number; max: number; kootas: { key: string; label: string; score: number; max: number }[] } | null;
  shortlisted: boolean;
  contactPerson?: ContactPerson | null;
  interest: InterestLink | null;
}

export interface InterestItem {
  id: string;
  status: string;
  note: string | null;
  direction: "sent" | "received";
  initiatedByBureau: string | null;
  updatedAt: string;
  otherCandidate: {
    id: string;
    profileCode: string;
    fullName: string;
    age: number;
    city: string;
    religion: string;
    community: string;
    education: string;
    profession: string;
    avatarTone: string;
    blurPhotos: boolean;
    photos: PhotoReference[];
    managedByBureau: string | null;
    canChat: boolean;
    contactPhone: string | null;
    contactEmail: string | null;
    contactPerson?: ContactPerson | null;
  };
}

export interface Thread {
  candidateId: string;
  interestId: string;
  iSentInterest: boolean;
  fullName: string;
  age: number;
  city: string;
  profession: string;
  avatarTone: string;
  photos: PhotoReference[];
  contactPhone?: string | null;
  contactPerson?: ContactPerson | null;
  lastMessage: string | null;
  lastMessageMine: boolean;
  lastMessageAt: string;
  unread: number;
}

export interface ChatMessage {
  id: string;
  fromCandidateId: string;
  body: string;
  createdAt: string;
}

export interface Preference {
  gender: string | null;
  minAge: number;
  maxAge: number;
  minHeightCm: number;
  maxHeightCm: number;
  minIncomeLakhs: number;
  religions: string;
  communities: string;
  cities: string;
  maritalStatuses: string;
  educations: string;
  diets: string;
  mustHaveReligion: boolean;
  mustHaveLocation: boolean;
}

export interface MyProfile extends BiodataCandidate {
  /** Null for a bureau's client. Members always have one. */
  userId?: string | null;
  /** The account holder's own name, for a profile made for someone else. */
  accountName?: string | null;
  visibleToBureaus: boolean;
  hideContactInfo: boolean;
  profileStatus: string;
  completionScore: number;
  onboardedAt: string | null;
  /** When the member confirmed the facts on the profile. Empty for members from before the check existed. */
  detailsConfirmedAt?: string | Date | null;
  /** Calculated on the server from the birth answers, as it stood when the page loaded. */
  horoscope?: HoroscopeResult;
}
