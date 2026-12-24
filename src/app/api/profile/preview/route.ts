import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { PROFILE_SELECT } from "@/lib/candidate-select";
import { calcAge } from "@/lib/matching";
import { prisma } from "@/lib/prisma";
import { contactPersonFor, sanitizeCandidateForViewer } from "@/lib/privacy";

export const runtime = "nodejs";

/**
 * The member's own profile as another member gets it, before a match (match=0) or after one
 * (match=1). It passes through the same sanitizer as a real viewer's reply, as an unrelated
 * member with no ids, and it works before the profile is visible.
 */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const own = user.role === "USER" && user.candidate
    ? await prisma.candidateProfile.findUnique({ where: { id: user.candidate.id }, select: PROFILE_SELECT })
    : null;
  if (!own) return NextResponse.json({ error: "Profile not found." }, { status: 404 });

  const matched = new URL(request.url).searchParams.get("match") === "1";
  const { user: account, ...profile } = own;
  return NextResponse.json({
    candidate: {
      ...sanitizeCandidateForViewer(profile, { viewerRole: "USER", hasMutualMatch: matched }),
      managedByBureau: own.managedByBureau,
      contactPerson: contactPersonFor(own, account?.fullName, { matched, privileged: false }),
      age: calcAge(own.dateOfBirth),
      // What a viewer works out for themselves. There is no viewer here.
      matchScore: 0,
      criteria: [],
      shortlisted: false,
      interest: null,
      guna: null,
    },
  });
}
