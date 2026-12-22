import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, logAudit } from "@/lib/auth";
import { calcAge } from "@/lib/matching";

export const runtime = "nodejs";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (user.role === "USER" && user.candidate) {
    const interests = await prisma.interest.findMany({
      where: {
        OR: [
          { fromCandidateId: user.candidate.id },
          { toCandidateId: user.candidate.id },
        ],
      },
      include: {
        fromCandidate: {
          include: {
            managedByBureau: { select: { businessName: true } },
            photos: {
              select: { id: true, sortOrder: true, isPrimary: true },
              orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
            },
          },
        },
        toCandidate: {
          include: {
            managedByBureau: { select: { businessName: true } },
            photos: {
              select: { id: true, sortOrder: true, isPrimary: true },
              orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
            },
          },
        },
        initiatedByBureau: { select: { businessName: true } },
      },
      orderBy: { updatedAt: "desc" },
    });

    const formatted = interests.map((i) => {
      const direction = i.fromCandidateId === user.candidate!.id ? "sent" : "received";
      const other = direction === "sent" ? i.toCandidate : i.fromCandidate;
      return {
        id: i.id,
        status: i.status,
        note: i.note,
        direction,
        initiatedByBureau: i.initiatedByBureau?.businessName ?? null,
        createdAt: i.createdAt,
        updatedAt: i.updatedAt,
        otherCandidate: {
          id: other.id,
          profileCode: other.profileCode,
          fullName: other.fullName,
          age: calcAge(other.dateOfBirth),
          city: other.city,
          religion: other.religion,
          community: other.community,
          education: other.education,
          profession: other.profession,
          avatarTone: other.avatarTone,
          blurPhotos: other.blurPhotos,
          photos: other.photos,
          managedByLabel: other.managedByLabel,
          managedByBureau: other.managedByBureau?.businessName ?? null,
          contactPhone: i.status === "ACCEPTED" ? other.contactPhone : null,
          contactEmail: i.status === "ACCEPTED" ? other.contactEmail : null,
        },
      };
    });

    return NextResponse.json({ interests: formatted });
  }

  if (user.role === "BUREAU" && user.bureau) {
    const interests = await prisma.interest.findMany({
      where: { initiatedByBureauId: user.bureau.id },
      include: {
        fromCandidate: { select: { id: true, profileCode: true, fullName: true, city: true } },
        toCandidate: { select: { id: true, profileCode: true, fullName: true, city: true } },
      },
      orderBy: { updatedAt: "desc" },
    });
    return NextResponse.json({ interests });
  }

  return NextResponse.json({ interests: [] });
}

const createInterestSchema = z.object({
  toCandidateId: z.string().min(1),
  fromCandidateId: z.string().optional(), // used by BUREAU to introduce a client
  note: z.string().max(400).optional(),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const parsed = createInterestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid interest request." }, { status: 400 });
  }

  let fromId = user.candidate?.id;
  let bureauId: string | null = null;

  if (user.role === "BUREAU" && user.bureau) {
    if (user.bureau.approvalStatus !== "APPROVED") {
      return NextResponse.json(
        { error: "Your bureau must be approved before sending introductions." },
        { status: 403 }
      );
    }
    if (!parsed.data.fromCandidateId) {
      return NextResponse.json({ error: "Select a client profile to introduce." }, { status: 400 });
    }
    const owned = await prisma.candidateProfile.findFirst({
      where: { id: parsed.data.fromCandidateId, managedByBureauId: user.bureau.id },
    });
    if (!owned) {
      return NextResponse.json({ error: "You can only introduce your own managed clients." }, { status: 403 });
    }
    fromId = owned.id;
    bureauId = user.bureau.id;
  }

  if (!fromId || fromId === parsed.data.toCandidateId) {
    return NextResponse.json({ error: "Invalid target profile." }, { status: 400 });
  }

  const target = await prisma.candidateProfile.findUnique({
    where: { id: parsed.data.toCandidateId },
  });
  if (!target) {
    return NextResponse.json({ error: "Target profile not found." }, { status: 404 });
  }

  const interest = await prisma.interest.upsert({
    where: {
      fromCandidateId_toCandidateId: {
        fromCandidateId: fromId,
        toCandidateId: parsed.data.toCandidateId,
      },
    },
    update: {
      status: "PENDING",
      note: parsed.data.note || null,
      initiatedByBureauId: bureauId,
    },
    create: {
      fromCandidateId: fromId,
      toCandidateId: parsed.data.toCandidateId,
      note: parsed.data.note || null,
      initiatedByBureauId: bureauId,
      status: "PENDING",
    },
  });

  if (bureauId && user.bureau) {
    await logAudit({
      actorUserId: user.id,
      actorRole: "BUREAU",
      action: "INTRO_SENT",
      entityType: "Interest",
      entityId: interest.id,
      summary: `${user.bureau.businessName} sent an introduction to ${target.fullName} (${target.profileCode}).`,
    });
  }

  return NextResponse.json({ interest }, { status: 201 });
}

const patchInterestSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["ACCEPTED", "DECLINED", "WITHDRAWN"]),
});

export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user || !user.candidate) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const parsed = patchInterestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update." }, { status: 400 });
  }

  const existing = await prisma.interest.findUnique({ where: { id: parsed.data.id } });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (parsed.data.status === "WITHDRAWN" && existing.fromCandidateId !== user.candidate.id) {
    return NextResponse.json({ error: "Only the sender can withdraw." }, { status: 403 });
  }
  if (
    (parsed.data.status === "ACCEPTED" || parsed.data.status === "DECLINED") &&
    existing.toCandidateId !== user.candidate.id
  ) {
    return NextResponse.json({ error: "Only the recipient can respond." }, { status: 403 });
  }

  const updated = await prisma.interest.update({
    where: { id: existing.id },
    data: { status: parsed.data.status },
  });

  return NextResponse.json({ interest: updated });
}
