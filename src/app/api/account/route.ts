import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { fail, readJson } from "@/lib/api";
import { destroySession, getCurrentUser, logAudit } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";
import { deletePhotos } from "@/lib/storage";

export const runtime = "nodejs";

/** Permanently deletes the signed-in account, its profile, photos and conversations. */
export async function DELETE(req: Request) {
  const user = await getCurrentUser();
  if (!user) return fail(401, "Unauthorized");
  if (user.role === "ADMIN") return fail(403, "Admin accounts can't be deleted here.");
  const limited = await rateLimit(`password-check:${user.id}`, 5, 15 * 60);
  if (limited) return limited;

  const { password } = await readJson(req);
  if (typeof password !== "string" || !(await bcrypt.compare(password, user.passwordHash))) {
    return fail(400, "That password isn't correct.");
  }

  // A bureau's offline clients have no login of their own, so they go with the bureau.
  const profiles = {
    OR: [
      { userId: user.id },
      ...(user.bureau ? [{ managedByBureauId: user.bureau.id, userId: null }] : []),
    ],
  };
  const photos = await prisma.candidatePhoto.findMany({
    where: { candidate: { is: profiles } },
    select: { pathname: true, previewPath: true },
  });
  try {
    await deletePhotos(photos.flatMap((p) => [p.pathname, p.previewPath]));
  } catch (error) {
    console.error("Account deletion could not remove photos.", error);
    return fail(502, "We couldn't remove your photos just now, so nothing was deleted. Try again shortly.");
  }

  await destroySession();
  await prisma.$transaction([
    prisma.candidateProfile.deleteMany({ where: profiles }),
    prisma.user.delete({ where: { id: user.id } }),
  ]);
  await logAudit({
    actorRole: user.role,
    action: "ACCOUNT_DELETED",
    entityType: "User",
    entityId: user.id,
    summary: `A ${user.role.toLowerCase()} account was deleted by its owner.`,
  });
  return NextResponse.json({ ok: true });
}
