import { deletePhotos } from "@/lib/storage";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { gunaBetween } from "@/lib/horoscope-fill";
import { getCurrentUser } from "@/lib/auth";
import { calcAge, computeMatchScore } from "@/lib/matching";
import { CARD_SELECT } from "@/lib/candidate-select";
import { stateOfCity } from "@/lib/places";
import { contactPersonFor, sanitizeCandidateForViewer } from "@/lib/privacy";
import { withoutUnconfirmedDefaults } from "@/lib/profile-tiers";
import { activeInterest } from "@/lib/interest-rules";
import { isBlockedPair } from "@/lib/visibility";

export const runtime = "nodejs";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const candidate = await prisma.candidateProfile.findUnique({
    where: { id: (await context.params).id },
    select: {
      ...CARD_SELECT,
      profileStatus: true,
      managedByBureau: {
        select: { id: true, businessName: true, city: true, contactPhone: true, approvalStatus: true },
      },
    },
  });

  if (!candidate) {
    return NextResponse.json({ error: "Profile not found." }, { status: 404 });
  }

  const isOwn = candidate.id === user.candidate?.id;
  const isManaged = Boolean(user.bureau && candidate.managedByBureauId === user.bureau.id);
  if (user.role !== "ADMIN" && !isOwn && !isManaged) {
    const isPublic =
      candidate.profileStatus === "ACTIVE" &&
      candidate.onboardedAt !== null &&
      (candidate.user === null || candidate.user.status === "ACTIVE");
    const bureauAllowed =
      user.role !== "BUREAU" || (user.bureau?.approvalStatus === "APPROVED" && candidate.visibleToBureaus);
    const blocked = user.candidate ? await isBlockedPair(user.candidate.id, candidate.id) : false;
    if (!isPublic || !bureauAllowed || blocked) {
      return NextResponse.json({ error: "This profile isn't available." }, { status: 404 });
    }
  }

  let hasMutualMatch = false;
  let interest = null;
  if (user.role === "USER" && user.candidate) {
    if (candidate.id !== user.candidate.id) {
      // Lets the other person see who looked at their profile. Never blocks the page.
      await prisma.profileView
        .upsert({
          where: { viewerId_viewedId: { viewerId: user.candidate.id, viewedId: candidate.id } },
          update: { viewedAt: new Date() },
          create: { viewerId: user.candidate.id, viewedId: candidate.id },
        })
        .catch(() => null);
    }
    const found = activeInterest(await prisma.interest.findMany({
      where: {
        OR: [
          { fromCandidateId: user.candidate.id, toCandidateId: candidate.id },
          { fromCandidateId: candidate.id, toCandidateId: user.candidate.id },
        ],
      },
    }));
    if (found) {
      hasMutualMatch = found.status === "ACCEPTED";
      interest = {
        id: found.id,
        status: found.status,
        direction: found.fromCandidateId === user.candidate.id ? "sent" : "received",
      };
    }
  }

  const { user: account, ...profile } = candidate;
  const safe = sanitizeCandidateForViewer(profile, {
    viewerRole: user.role,
    viewerCandidateId: user.candidate?.id,
    viewerBureauId: user.bureau?.id,
    hasMutualMatch,
  });

  // Scored without defaults nobody chose, so the criteria never print one.
  const match = computeMatchScore(withoutUnconfirmedDefaults(candidate), user.candidate?.preference, { stateOf: stateOfCity });
  let bureauNote = null;
  if (user.role === "BUREAU" && user.bureau) {
    bureauNote = await prisma.bureauNote.findUnique({
      where: {
        bureauId_candidateId: {
          bureauId: user.bureau.id,
          candidateId: candidate.id,
        },
      },
    });
  }

  return NextResponse.json({
    candidate: {
      ...safe,
      managedByBureau: candidate.managedByBureau,
      contactPerson: contactPersonFor(candidate, account?.fullName, {
        matched: hasMutualMatch,
        privileged: isOwn || isManaged || user.role === "ADMIN",
      }),
      age: calcAge(candidate.dateOfBirth),
      matchScore: match.score,
      matchReasons: match.reasons,
      criteria: match.criteria,
      interest,
      guna: user.candidate ? gunaBetween(user.candidate, candidate) : null,
      bureauNote,
    },
  });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const candidate = await prisma.candidateProfile.findUnique({
    where: { id: (await context.params).id },
  });
  if (!candidate) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const canDelete =
    user.role === "ADMIN" ||
    (user.role === "BUREAU" && user.bureau && candidate.managedByBureauId === user.bureau.id);

  if (!canDelete) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const photos = await prisma.candidatePhoto.findMany({
    where: { candidateId: candidate.id },
    select: { pathname: true, previewPath: true },
  });
  if (photos.length > 0) {
    try {
      await deletePhotos(photos.flatMap((photo) => [photo.pathname, photo.previewPath]));
    } catch (error) {
      console.error("Could not remove candidate photos from private storage.", error);
      return NextResponse.json(
        { error: "Candidate photos could not be removed. Please try again." },
        { status: 502 }
      );
    }
  }

  await prisma.candidateProfile.delete({ where: { id: candidate.id } });
  return NextResponse.json({ ok: true });
}
