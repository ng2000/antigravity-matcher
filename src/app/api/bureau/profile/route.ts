import { plainError } from "@/lib/field-errors";
import { NextResponse } from "next/server";
import { readJson } from "@/lib/api";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, logAudit } from "@/lib/auth";
import { clearCopiedContacts } from "@/lib/client-contact";

export const runtime = "nodejs";

const profileSchema = z.object({
  businessName: z.string().trim().min(2).max(120),
  licenseNumber: z.string().trim().max(100).nullable(),
  city: z.string().trim().min(1).max(100),
  state: z.string().trim().min(1).max(100),
  description: z.string().trim().max(2000).nullable(),
  contactPhone: z.string().trim().min(6).max(24),
  contactEmail: z.string().trim().email().max(254),
});

export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "BUREAU" || !user.bureau) {
    return NextResponse.json({ error: "Only marriage bureaus can edit their business profile." }, { status: 403 });
  }

  const body = await readJson(req);
  const parsed = profileSchema.safeParse(body, { error: plainError });
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid bureau profile details.", field: parsed.error.issues[0]?.path.join(".") },
      { status: 400 }
    );
  }

  const before = user.bureau;
  // Clients still holding a copy of the old number or email go back to using the bureau's.
  const profile = await prisma.$transaction(async (tx) => {
    const saved = await tx.bureauProfile.update({ where: { id: before.id }, data: parsed.data });
    await clearCopiedContacts(tx, before.id, before, saved);
    return saved;
  });

  await logAudit({
    actorUserId: user.id,
    actorRole: "BUREAU",
    action: "BUREAU_PROFILE_UPDATED",
    entityType: "BureauProfile",
    entityId: profile.id,
    summary: `${profile.businessName} updated business profile details.`,
  });

  return NextResponse.json({ profile });
}
