import { readPhoto, storePhoto, deletePhotos } from "@/lib/storage";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getPhotoViewer } from "@/lib/auth";
import { getPhotoAccess } from "@/lib/photo-access";
import { makeThumb, thumbPathFor } from "@/lib/thumbnail";

export const runtime = "nodejs";

/** The clear small copy. A photo from before there were any gets one on its first request. */
async function readThumb(photo: { id: string; pathname: string; thumbPath: string | null }) {
  const stored = photo.thumbPath ? await readPhoto(photo.thumbPath) : null;
  if (stored) return stored;
  const original = await readPhoto(photo.pathname);
  if (!original) return null;
  const bytes = await makeThumb(Buffer.from(await new Response(original.body).arrayBuffer()));
  const thumbPath = thumbPathFor(photo.pathname);
  try {
    await storePhoto(thumbPath, bytes, "image/webp");
    const { count } = await prisma.candidatePhoto.updateMany({ where: { id: photo.id }, data: { thumbPath } });
    // Deleted while the copy was being made: it must not be left behind.
    if (count === 0) await deletePhotos([thumbPath]);
  } catch (error) {
    console.error("Could not save a photo thumbnail.", error);
  }
  return { body: new Uint8Array(bytes), contentType: "image/webp", size: bytes.length };
}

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
      id: true,
      pathname: true,
      previewPath: true,
      thumbPath: true,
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

  // The server picks the file. The query can only ask for less: the blurred copy, or a smaller clear one.
  const params = new URL(request.url).searchParams;
  const clear = access.showOriginal && params.get("v") !== "blurred";
  const variant = !clear ? "blurred" : params.get("size") === "thumb" ? "thumb" : "full";

  const cache = {
    ETag: `"${photo.id}-${variant}"`,
    "Cache-Control": "private, max-age=300",
    Vary: "Cookie",
  };
  // Only after the access check, so a cached copy never outlives permission for longer than max-age.
  const known = request.headers.get("if-none-match")?.split(",").map((tag) => tag.trim().replace(/^W\//, ""));
  if (known?.includes(cache.ETag)) {
    return new NextResponse(null, { status: 304, headers: cache });
  }

  try {
    const image = variant === "thumb" ? await readThumb(photo) : await readPhoto(variant === "full" ? photo.pathname : photo.previewPath);
    if (!image) {
      return NextResponse.json({ error: "Photo not found." }, { status: 404 });
    }

    return new NextResponse(image.body, {
      headers: {
        ...cache,
        "Content-Type": image.contentType,
        "Content-Length": String(image.size),
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "X-Content-Type-Options": "nosniff",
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
