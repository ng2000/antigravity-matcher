import { deletePhotos } from "@/lib/storage";
import { NextResponse } from "next/server";
import { readJson } from "@/lib/api";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, logAudit } from "@/lib/auth";
import { canManageCandidatePhotos } from "@/lib/candidate-photo-access";
import { refreshCompletionScore } from "@/lib/completion";

export const runtime = "nodejs";

const orderSchema = z.object({
  photoIds: z.array(z.string().min(1)).min(1).max(6),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  const parsed = orderSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid photo order." }, { status: 400 });
  }
  const photoIds = parsed.data.photoIds;
  if (new Set(photoIds).size !== photoIds.length || !photoIds.includes((await context.params).id)) {
    return NextResponse.json({ error: "Invalid photo order." }, { status: 400 });
  }

  const targetPhoto = await prisma.candidatePhoto.findUnique({
    where: { id: (await context.params).id },
    select: { candidateId: true },
  });
  if (!targetPhoto) return NextResponse.json({ error: "Photo not found." }, { status: 404 });
  if (!user || !(await canManageCandidatePhotos(user, targetPhoto.candidateId))) {
    return NextResponse.json({ error: "You cannot manage photos for this profile." }, { status: 403 });
  }

  const current = await prisma.candidatePhoto.findMany({
    where: { candidateId: targetPhoto.candidateId },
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
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  const photo = await prisma.candidatePhoto.findUnique({
    where: { id: (await context.params).id },
  });
  if (!photo) {
    return NextResponse.json({ error: "Photo not found." }, { status: 404 });
  }
  if (!user || !(await canManageCandidatePhotos(user, photo.candidateId))) {
    return NextResponse.json({ error: "You cannot manage photos for this profile." }, { status: 403 });
  }

  try {
    await deletePhotos([photo.pathname, photo.previewPath, ...(photo.thumbPath ? [photo.thumbPath] : [])]);
  } catch (error) {
    console.error("Could not delete profile photo from private storage.", error);
    return NextResponse.json(
      { error: "Photo could not be deleted. Please try again." },
      { status: 502 }
    );
  }

  const remaining = await prisma.candidatePhoto.findMany({
    where: { candidateId: photo.candidateId, id: { not: photo.id } },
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
  await refreshCompletionScore(photo.candidateId).catch((error) => console.error("Could not update the completion score.", error));

  // The log names the profile by its code, which a person can look up.
  const logged = await prisma.candidateProfile.findUnique({ where: { id: photo.candidateId }, select: { profileCode: true } });
  await logAudit({
    actorUserId: user.id,
    actorRole: user.role,
    action: "PROFILE_PHOTO_DELETED",
    entityType: "CandidatePhoto",
    entityId: photo.id,
    summary: `Deleted a profile photo for ${logged?.profileCode ?? "a removed profile"}.`,
  });

  return NextResponse.json({ ok: true });
}
