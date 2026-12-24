import { readPhoto } from "@/lib/storage";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getPhotoViewer } from "@/lib/auth";
import { getPhotoAccess } from "@/lib/photo-access";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getPhotoViewer();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const photo = await prisma.candidatePhoto.findUnique({
    where: { id: (await context.params).id },
    select: {
      pathname: true,
      previewPath: true,
      candidate: {
        select: {
          id: true,
          userId: true,
          managedByBureauId: true,
          visibleToBureaus: true,
          blurPhotos: true,
        },
      },
    },
  });
  if (!photo) {
    return NextResponse.json({ error: "Photo not found." }, { status: 404 });
  }

  const access = await getPhotoAccess(user, photo.candidate);
  if (!access.allowed) {
    return NextResponse.json({ error: "You cannot view this photo." }, { status: 403 });
  }

  // Asking for the blurred copy can only reduce access, so it is honoured for everyone, the owner included.
  const blurred = new URL(request.url).searchParams.get("v") === "blurred";

  try {
    const image = await readPhoto(access.showOriginal && !blurred ? photo.pathname : photo.previewPath);
    if (!image) {
      return NextResponse.json({ error: "Photo not found." }, { status: 404 });
    }

    return new NextResponse(image.body, {
      headers: {
        "Content-Type": image.contentType,
        "Content-Length": String(image.size),
        "Cache-Control": "private, max-age=300",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "X-Content-Type-Options": "nosniff",
        Vary: "Cookie",
      },
    });
  } catch (error) {
    console.error("Could not read profile photo from private storage.", error);
    return NextResponse.json(
      { error: "Photo is temporarily unavailable." },
      { status: 502 }
    );
  }
}
