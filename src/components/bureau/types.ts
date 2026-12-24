import type { Candidate } from "../member/types";

export interface BureauCandidate extends Candidate {
  bureauNote: { pipelineStage: string; note: string } | null;
}

/** The other side of an introduction. The facts are there only for someone open to bureaus. */
export interface OtherParty extends Party {
  age?: number;
  profession?: string;
  education?: string;
  religion?: string;
  community?: string;
  avatarTone?: string;
  blurPhotos?: boolean;
  photos?: Candidate["photos"];
}

export interface FollowUp {
  id: string;
  pipelineStage: string;
  note: string;
  updatedAt: string;
  candidate: { id: string; profileCode: string; fullName: string; city: string; profession: string };
}

export interface Party {
  id: string;
  profileCode: string;
  fullName: string;
  city: string;
  contactPhone: string | null;
  contactEmail: string | null;
}

export interface Introduction {
  id: string;
  status: string;
  note: string | null;
  fromCandidate: OtherParty;
  toCandidate: OtherParty;
  updatedAt: string;
}

export interface BureauInfo {
  id: string;
  businessName: string;
  city: string;
  state: string;
  licenseNumber: string | null;
  approvalStatus: string;
  description: string | null;
  contactPhone: string;
  contactEmail: string;
}
