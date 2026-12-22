import { get } from "@vercel/blob";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getPhotoViewer } from "@/lib/auth";
import { getPhotoAccess } from "@/lib/photo-access";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: { id: string } }
) {
  const user = await getPhotoViewer();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const photo = await prisma.candidatePhoto.findUnique({
    where: { id: context.params.id },
    select: {
      pathname: true,
      previewPath: true,
      candidate: {
        select: {
          id: true,
          userId: true,
          managedByBureauId: true,
          profileStatus: true,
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

  try {
    const image = await get(
      access.showOriginal ? photo.pathname : photo.previewPath,
      { access: "private" }
    );
    if (!image || image.statusCode !== 200) {
      return NextResponse.json({ error: "Photo not found." }, { status: 404 });
    }

    return new NextResponse(image.stream, {
      headers: {
        "Content-Type": image.blob.contentType,
        "Content-Length": String(image.blob.size),
        "Cache-Control": "private, no-store",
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
