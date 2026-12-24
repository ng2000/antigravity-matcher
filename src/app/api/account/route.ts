import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { fail, readJson } from "@/lib/api";
import { destroySession, getCurrentUser, logAudit } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";
import { deletePhotos } from "@/lib/storage";
import { deletionRecords } from "@/lib/report-records";

export const runtime = "nodejs";

const emailChange = z.object({
  email: z.string().trim().toLowerCase().email("Enter an email address like name@example.com.").max(254, "Enter an email address like name@example.com."),
  password: z.string({ error: "That password isn't correct." }).max(200, "That password isn't correct."),
});

/** Changes the sign-in email, so that a mistyped one can be corrected. Members only. */
export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user) return fail(401, "Unauthorized");
  if (user.role !== "USER") return fail(403, "Only members can change the sign-in email here.");
  const parsed = emailChange.safeParse(await readJson(req));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return fail(400, issue.message, undefined, { field: issue.path[0]?.toString() });
  }
  const limited = await rateLimit(`password-check:${user.id}`, 5, 15 * 60);
  if (limited) return limited;
  const { email, password } = parsed.data;
  if (!(await bcrypt.compare(password, user.passwordHash))) {
    return fail(400, "That password isn't correct.", undefined, { field: "password" });
  }

  try {
    await prisma.$transaction([
      prisma.user.update({ where: { id: user.id }, data: { email, emailVerified: false } }),
      // The contact email follows only if the member never set a different one.
      prisma.candidateProfile.updateMany({ where: { userId: user.id, contactEmail: { equals: user.email, mode: "insensitive" } }, data: { contactEmail: email } }),
      // A reset link already sent to the old address must stop working.
      prisma.passwordResetToken.deleteMany({ where: { userId: user.id } }),
    ]);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return fail(409, "An account with this email already exists.", undefined, { field: "email" });
    }
    console.error("Email change error:", err);
    return fail(500, "Something went wrong on our side. Try again shortly.");
  }
  await logAudit({ actorUserId: user.id, actorRole: user.role, action: "EMAIL_CHANGED", entityType: "User", entityId: user.id, summary: "A member changed their sign-in email." });
  const profile = await prisma.candidateProfile.findFirst({ where: { userId: user.id }, select: { contactEmail: true } });
  return NextResponse.json({ email, contactEmail: profile?.contactEmail ?? email });
}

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
    select: { pathname: true, previewPath: true, thumbPath: true },
  });
  try {
    await deletePhotos(photos.flatMap((p) => [p.pathname, p.previewPath, ...(p.thumbPath ? [p.thumbPath] : [])]));
  } catch (error) {
    console.error("Account deletion could not remove photos.", error);
    return fail(502, "We couldn't remove your photos just now, so nothing was deleted. Try again shortly.");
  }

  // Deleting takes the reports with it, so what the administrator needs is written down first.
  const select = { reason: true, details: true, evidence: true, reportedCandidate: { select: { id: true, profileCode: true } } } as const;
  const [about, filed, own] = await Promise.all([
    prisma.report.findMany({ where: { status: "OPEN", reportedCandidate: { is: profiles } }, select, orderBy: { createdAt: "asc" } }),
    prisma.report.findMany({ where: { status: "OPEN", reporterUserId: user.id }, select, orderBy: { createdAt: "asc" } }),
    prisma.candidateProfile.findFirst({ where: { userId: user.id }, select: { profileCode: true } }),
  ]);
  const records = deletionRecords(about, filed, own?.profileCode ?? (user.bureau ? user.bureau.businessName : "no profile"));

  await destroySession();
  await prisma.$transaction([
    prisma.auditLog.createMany({ data: records.map((record) => ({ ...record, actorRole: user.role })) }),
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
