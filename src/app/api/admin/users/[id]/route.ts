import { plainError } from "@/lib/field-errors";
import { NextResponse } from "next/server";
import { readJson } from "@/lib/api";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, logAudit } from "@/lib/auth";
import { refuseLoosening } from "@/lib/profile-rules";
import { profileCopies } from "@/lib/admin-rules";
import { normalisePhone, PHONE_MESSAGE } from "@/lib/phone";
import { clearCopiedContacts } from "@/lib/client-contact";

export const runtime = "nodejs";

const schema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  email: z.string().email().max(254).optional(),
  phone: z.string().trim().max(24).nullable().optional(),
  status: z.enum(["ACTIVE", "SUSPENDED", "BANNED"]).optional(),
  candidate: z.object({
    city: z.string().trim().min(1).max(100).optional(),
    state: z.string().trim().min(1).max(100).optional(),
    religion: z.string().trim().min(1).max(80).optional(),
    community: z.string().trim().min(1).max(100).optional(),
    profession: z.string().trim().min(1).max(120).optional(),
    education: z.string().trim().min(1).max(120).optional(),
    profileStatus: z.enum(["ACTIVE", "HIDDEN", "SUSPENDED"]).optional(),
    verificationStatus: z.enum(["PENDING", "VERIFIED", "FLAGGED"]).optional(),
    visibleToBureaus: z.boolean().optional(),
    hideContactInfo: z.boolean().optional(),
  }).partial().optional(),
  bureau: z.object({
    businessName: z.string().trim().min(2).max(120).optional(),
    licenseNumber: z.string().trim().max(100).nullable().optional(),
    city: z.string().trim().min(1).max(100).optional(),
    state: z.string().trim().min(1).max(100).optional(),
    contactPhone: z.string().trim().min(6).max(24).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    planTier: z.enum(["STARTER", "AGENCY_PRO"]).optional(),
  }).partial().optional(),
}).refine((data) => Object.keys(data).length > 0, "Provide at least one field to update.");

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const admin = await getCurrentUser();
  if (!admin || admin.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const body = await readJson(req);
  const parsed = schema.safeParse(body, { error: plainError });
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid update.", field: parsed.error.issues[0]?.path.join(".") },
      { status: 400 }
    );
  }

  const data = parsed.data;
  if ((await context.params).id === admin.id && data.status && data.status !== "ACTIVE") {
    return NextResponse.json({ error: "You cannot suspend or ban your own admin account." }, { status: 400 });
  }

  const existing = await prisma.user.findUnique({
    where: { id: (await context.params).id },
    select: {
      id: true,
      email: true,
      phone: true,
      candidate: { select: { id: true, userId: true, hideContactInfo: true, visibleToBureaus: true, managedByLabel: true, contactEmail: true, contactPhone: true } },
      bureau: { select: { id: true, contactPhone: true, contactEmail: true } },
    },
  });
  if (!existing) return NextResponse.json({ error: "Account not found." }, { status: 404 });
  if (data.candidate && !existing.candidate) {
    return NextResponse.json({ error: "This account has no member profile." }, { status: 400 });
  }
  const loosened = data.candidate && refuseLoosening(existing.candidate!, data.candidate);
  if (loosened) return NextResponse.json({ error: loosened }, { status: 403 });
  if (data.bureau && !existing.bureau) {
    return NextResponse.json({ error: "This account has no bureau profile." }, { status: 400 });
  }

  if (existing.bureau && data.phone !== undefined && (data.phone ?? "").length < 6) {
    return NextResponse.json({ error: "A bureau account needs a phone number.", field: "phone" }, { status: 400 });
  }
  if (existing.candidate && data.phone && data.phone !== existing.phone && !normalisePhone(data.phone)) {
    return NextResponse.json({ error: PHONE_MESSAGE, field: "phone" }, { status: 400 });
  }
  const copies = existing.candidate && profileCopies(existing, data, existing.candidate);

  try {
    const updatedUser = await prisma.$transaction(async (tx) => {
      const userData: {
        fullName?: string;
        email?: string;
        phone?: string | null;
        status?: string;
      } = {};
      if (data.fullName !== undefined) userData.fullName = data.fullName;
      if (data.email !== undefined) userData.email = data.email.trim().toLowerCase();
      if (data.phone !== undefined) userData.phone = data.phone || null;
      if (data.status !== undefined) userData.status = data.status;

      await tx.user.update({ where: { id: existing.id }, data: userData });

      if (existing.candidate && (data.candidate || Object.keys(copies!).length > 0)) {
        await tx.candidateProfile.update({
          where: { id: existing.candidate.id },
          data: { ...data.candidate, ...copies },
        });
      }

      if (existing.bureau && (data.bureau || data.email || data.phone !== undefined)) {
        const saved = await tx.bureauProfile.update({
          where: { id: existing.bureau.id },
          data: {
            ...data.bureau,
            ...(data.email !== undefined ? { contactEmail: data.email.trim().toLowerCase() } : {}),
            ...(data.phone ? { contactPhone: data.phone } : {}),
          },
        });
        await clearCopiedContacts(tx, existing.bureau.id, existing.bureau, saved);
      }

      if (data.status && data.status !== "ACTIVE") {
        await tx.session.deleteMany({ where: { userId: existing.id } });
      }

      return tx.user.findUniqueOrThrow({
        where: { id: existing.id },
        select: {
          id: true,
          email: true,
          fullName: true,
          phone: true,
          role: true,
          status: true,
          createdAt: true,
          candidate: {
            select: {
              id: true,
              profileCode: true,
              gender: true,
              dateOfBirth: true,
              city: true,
              state: true,
              religion: true,
              community: true,
              profession: true,
              education: true,
              contactPhone: true,
              profileStatus: true,
              verificationStatus: true,
            },
          },
          bureau: {
            select: {
              id: true,
              businessName: true,
              licenseNumber: true,
              city: true,
              state: true,
              contactPhone: true,
              contactEmail: true,
              description: true,
              approvalStatus: true,
              planTier: true,
            },
          },
        },
      });
    });

    await logAudit({
      actorUserId: admin.id,
      actorRole: "ADMIN",
      action: data.status && data.status !== "ACTIVE" ? `USER_${data.status}` : "USER_UPDATED",
      entityType: "User",
      entityId: updatedUser.id,
      summary: `Admin updated ${updatedUser.role} account ${updatedUser.email}; fields: ${Object.keys(data).join(", ")}.`,
    });

    return NextResponse.json({ user: updatedUser });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "An account with this email already exists.", field: "email" }, { status: 409 });
    }
    console.error("Admin user update failed:", error);
    return NextResponse.json({ error: "Could not update the account." }, { status: 500 });
  }
}
