import { del } from "@vercel/blob";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, logAudit } from "@/lib/auth";

export const runtime = "nodejs";

const orderSchema = z.object({
  photoIds: z.array(z.string().min(1)).min(1).max(6),
});

export async function PATCH(
  request: Request,
  context: { params: { id: string } }
) {
  const user = await getCurrentUser();
  if (!user?.candidate || user.role !== "USER") {
    return NextResponse.json({ error: "Only profile owners can manage photos." }, { status: 403 });
  }

  const parsed = orderSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid photo order." }, { status: 400 });
  }
  const photoIds = parsed.data.photoIds;
  if (new Set(photoIds).size !== photoIds.length || !photoIds.includes(context.params.id)) {
    return NextResponse.json({ error: "Invalid photo order." }, { status: 400 });
  }

  const current = await prisma.candidatePhoto.findMany({
    where: { candidateId: user.candidate.id },
    select: { id: true },
  });
  const currentIds = new Set(current.map((photo) => photo.id));
  if (
    photoIds.length !== currentIds.size ||
    photoIds.some((id) => !currentIds.has(id))
  ) {
    return NextResponse.json({ error: "Photo list changed. Refresh and retry." }, { status: 409 });
  }

  await prisma.$transaction(
    photoIds.map((id, sortOrder) =>
      prisma.candidatePhoto.update({
        where: { id },
        data: { sortOrder, isPrimary: sortOrder === 0 },
      })
    )
  );

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: Request,
  context: { params: { id: string } }
) {
  const user = await getCurrentUser();
  if (!user?.candidate || user.role !== "USER") {
    return NextResponse.json({ error: "Only profile owners can delete photos." }, { status: 403 });
  }

  const photo = await prisma.candidatePhoto.findFirst({
    where: { id: context.params.id, candidateId: user.candidate.id },
  });
  if (!photo) {
    return NextResponse.json({ error: "Photo not found." }, { status: 404 });
  }

  try {
    await del([photo.pathname, photo.previewPath]);
  } catch (error) {
    console.error("Could not delete profile photo from private storage.", error);
    return NextResponse.json(
      { error: "Photo could not be deleted. Please try again." },
      { status: 502 }
    );
  }

  const remaining = await prisma.candidatePhoto.findMany({
    where: { candidateId: user.candidate.id, id: { not: photo.id } },
    select: { id: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });

  await prisma.$transaction([
    prisma.candidatePhoto.delete({ where: { id: photo.id } }),
    ...remaining.map((item, sortOrder) =>
      prisma.candidatePhoto.update({
        where: { id: item.id },
        data: { sortOrder, isPrimary: sortOrder === 0 },
      })
    ),
  ]);

  await logAudit({
    actorUserId: user.id,
    actorRole: user.role,
    action: "PROFILE_PHOTO_DELETED",
    entityType: "CandidatePhoto",
    entityId: photo.id,
    summary: `Deleted a profile photo for ${user.candidate.fullName} (${user.candidate.profileCode}).`,
  });

  return NextResponse.json({ ok: true });
}
