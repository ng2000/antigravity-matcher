import { randomUUID } from "crypto";
import { deletePhotos, storePhoto } from "@/lib/storage";
import sharp from "sharp";
import { makeThumb, thumbPathFor } from "@/lib/thumbnail";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, logAudit } from "@/lib/auth";
import { canManageCandidatePhotos } from "@/lib/candidate-photo-access";
import { refreshCompletionScore } from "@/lib/completion";
import { PHOTO_REVIEW_NOTICE } from "@/lib/profile-rules";

export const runtime = "nodejs";

const MAX_PHOTOS = 6;
const MAX_FILE_SIZE = 4 * 1024 * 1024;

function detectImageMime(bytes: Buffer): string | null {
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Candidate profile not found." }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const requestedCandidateId = searchParams.get("candidateId");
  const candidateId = user.role === "USER" ? user.candidate?.id : requestedCandidateId;
  if (!candidateId || !(await canManageCandidatePhotos(user, candidateId))) {
    return NextResponse.json({ error: "Candidate profile not found." }, { status: 403 });
  }

  const photos = await prisma.candidatePhoto.findMany({
    where: { candidateId },
    select: { id: true, sortOrder: true, isPrimary: true, createdAt: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });

  return NextResponse.json({ photos, maxPhotos: MAX_PHOTOS });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Choose an image to upload." }, { status: 400 });
  }

  const entry = formData.get("file");
  if (!(entry instanceof File)) {
    return NextResponse.json({ error: "Choose an image to upload." }, { status: 400 });
  }
  const requestedCandidateId = formData.get("candidateId");
  const candidateId = user?.role === "USER" ? user.candidate?.id : requestedCandidateId;
  if (
    !user ||
    typeof candidateId !== "string" ||
    !(await canManageCandidatePhotos(user, candidateId))
  ) {
    return NextResponse.json({ error: "You cannot manage photos for this profile." }, { status: 403 });
  }
  if (entry.size === 0 || entry.size > MAX_FILE_SIZE) {
    return NextResponse.json({ error: "Photos must be smaller than 4 MB." }, { status: 400 });
  }

  const bytes = Buffer.from(await entry.arrayBuffer());
  const mimeType = detectImageMime(bytes);
  if (!mimeType || entry.type !== mimeType) {
    return NextResponse.json(
      { error: "Use a valid JPEG, PNG, or WebP image." },
      { status: 400 }
    );
  }

  const existingCount = await prisma.candidatePhoto.count({
    where: { candidateId },
  });
  if (existingCount >= MAX_PHOTOS) {
    return NextResponse.json(
      { error: `You can upload up to ${MAX_PHOTOS} photos.` },
      { status: 409 }
    );
  }

  // Re-encoding strips EXIF, which can include the GPS location where the photo was taken.
  let original: Buffer;
  let preview: Buffer;
  let thumb: Buffer;
  try {
    original = await sharp(bytes, { limitInputPixels: 50_000_000 })
      .rotate()
      .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
    preview = await sharp(original)
      .resize(480, 640, { fit: "cover" })
      .blur(28)
      .webp({ quality: 45 })
      .toBuffer();
    thumb = await makeThumb(original);
  } catch {
    return NextResponse.json(
      { error: "This image could not be processed. Try another photo." },
      { status: 400 }
    );
  }

  const photoId = randomUUID();
  const basePath = `profiles/${candidateId}/${photoId}`;
  const pathname = `${basePath}.webp`;
  const previewPath = `${basePath}-preview.webp`;
  const thumbPath = thumbPathFor(pathname);
  const storedPaths: string[] = [];

  try {
    // Stored together. Every write is waited for, so a failure can remove whatever did land.
    const writes = await Promise.allSettled(
      ([[pathname, original], [previewPath, preview], [thumbPath, thumb]] as const).map(async ([path, data]) => {
        await storePhoto(path, data, "image/webp");
        storedPaths.push(path);
      })
    );
    const failed = writes.find((write) => write.status === "rejected");
    if (failed) throw failed.reason;

    // A member's first photo is blurred for everyone else until the member says who can see it.
    const { photo, askVisibility, reviewAgain } = await prisma.$transaction(async (tx) => {
      const photo = await tx.candidatePhoto.create({
        data: {
          candidateId,
          pathname,
          previewPath,
          thumbPath,
          sortOrder: existingCount,
          isPrimary: existingCount === 0,
        },
        select: { id: true, sortOrder: true, isPrimary: true, createdAt: true },
      });
      // The review covered the photos too, so a new one from the member or bureau is looked at again.
      const reviewAgain = user.role !== "ADMIN" && (await tx.candidateProfile.updateMany({
        where: { id: candidateId, verificationStatus: "VERIFIED" },
        data: { verificationStatus: "PENDING" },
      })).count > 0;
      if (existingCount > 0) return { photo, askVisibility: false, reviewAgain };
      const { count } = await tx.candidateProfile.updateMany({
        where: { id: candidateId, userId: { not: null } },
        data: { blurPhotos: true },
      });
      return { photo, askVisibility: count > 0, reviewAgain };
    });
    // The photo is saved whatever happens here; the dashboard corrects a missed score on its next load.
    await refreshCompletionScore(candidateId).catch((error) => console.error("Could not update the completion score.", error));

    // The log names the profile by its code, which a person can look up.
    const logged = await prisma.candidateProfile.findUnique({ where: { id: candidateId }, select: { profileCode: true } });
    await logAudit({
      actorUserId: user.id,
      actorRole: user.role,
      action: "PROFILE_PHOTO_UPLOADED",
      entityType: "CandidatePhoto",
      entityId: photo.id,
      summary: `Uploaded a profile photo for ${logged?.profileCode ?? "a removed profile"}.`,
    });

    return NextResponse.json({ photo, askVisibility, ...(reviewAgain ? { notice: PHOTO_REVIEW_NOTICE } : {}) }, { status: 201 });
  } catch (error) {
    if (storedPaths.length > 0) {
      try {
        await deletePhotos(storedPaths);
      } catch (cleanupError) {
        console.error("Could not clean up an incomplete profile photo upload.", cleanupError);
      }
    }
    console.error("Profile photo upload failed.", error);
    return NextResponse.json(
      { error: "Photo upload failed. Please try again." },
      { status: 500 }
    );
  }
}
