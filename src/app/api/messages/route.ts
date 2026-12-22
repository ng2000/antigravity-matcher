import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { calcAge } from "@/lib/matching";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user || !user.candidate) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const peerId = searchParams.get("peerId");

  // All mutually accepted matches form available chat threads
  const mutualInterests = await prisma.interest.findMany({
    where: {
      status: "ACCEPTED",
      OR: [
        { fromCandidateId: user.candidate.id },
        { toCandidateId: user.candidate.id },
      ],
    },
    include: {
      fromCandidate: true,
      toCandidate: true,
    },
    orderBy: { updatedAt: "desc" },
  });

  const threads = await Promise.all(
    mutualInterests.map(async (i) => {
      const other = i.fromCandidateId === user.candidate!.id ? i.toCandidate : i.fromCandidate;
      const lastMsg = await prisma.message.findFirst({
        where: {
          OR: [
            { fromCandidateId: user.candidate!.id, toCandidateId: other.id },
            { fromCandidateId: other.id, toCandidateId: user.candidate!.id },
          ],
        },
        orderBy: { createdAt: "desc" },
      });
      return {
        candidateId: other.id,
        profileCode: other.profileCode,
        fullName: other.fullName,
        age: calcAge(other.dateOfBirth),
        city: other.city,
        profession: other.profession,
        avatarTone: other.avatarTone,
        lastMessage: lastMsg?.body ?? "You matched! Say hello.",
        lastMessageAt: lastMsg?.createdAt ?? i.updatedAt,
      };
    })
  );

  let messages: Array<{
    id: string;
    fromCandidateId: string;
    toCandidateId: string;
    body: string;
    createdAt: Date;
  }> = [];

  if (peerId && threads.some((t) => t.candidateId === peerId)) {
    messages = await prisma.message.findMany({
      where: {
        OR: [
          { fromCandidateId: user.candidate.id, toCandidateId: peerId },
          { fromCandidateId: peerId, toCandidateId: user.candidate.id },
        ],
      },
      orderBy: { createdAt: "asc" },
    });
  }

  return NextResponse.json({ threads, messages, myCandidateId: user.candidate.id });
}

const msgSchema = z.object({
  toCandidateId: z.string().min(1),
  body: z.string().trim().min(1).max(1000),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user || !user.candidate) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const raw = await req.json();
  const parsed = msgSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "Message cannot be empty." }, { status: 400 });
  }

  // Only allow chat if mutual match exists
  const mutual = await prisma.interest.findFirst({
    where: {
      status: "ACCEPTED",
      OR: [
        { fromCandidateId: user.candidate.id, toCandidateId: parsed.data.toCandidateId },
        { fromCandidateId: parsed.data.toCandidateId, toCandidateId: user.candidate.id },
      ],
    },
  });

  if (!mutual) {
    return NextResponse.json(
      { error: "Chat is unlocked only after a mutual match." },
      { status: 403 }
    );
  }

  const message = await prisma.message.create({
    data: {
      fromCandidateId: user.candidate.id,
      toCandidateId: parsed.data.toCandidateId,
      body: parsed.data.body,
    },
  });

  return NextResponse.json({ message }, { status: 201 });
}
