import type { Candidate } from "../member/types";

export interface BureauCandidate extends Candidate {
  bureauNote: { pipelineStage: string; note: string } | null;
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
  fromCandidate: Party;
  toCandidate: Party;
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
