import { NextResponse } from "next/server";
import { fail } from "@/lib/api";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { profilePhone } from "@/lib/support";

export const runtime = "nodejs";

/** Open requests, oldest first, with what the account itself holds. Administrators only. */
export async function GET() {
  const admin = await getCurrentUser();
  if (!admin || admin.role !== "ADMIN") return fail(403, "Admin access required.");

  const [rows, total] = await Promise.all([
    prisma.supportRequest.findMany({
      where: { status: "OPEN" },
      include: { user: { select: { id: true, email: true, role: true, candidate: { select: { profileCode: true, contactPhone: true, dateOfBirth: true } } } } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: 100,
    }),
    prisma.supportRequest.count({ where: { status: "OPEN" } }),
  ]);

  return NextResponse.json({
    total,
    requests: rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      email: r.email,
      name: r.name,
      typedPhone: r.phone,
      dateOfBirth: r.dateOfBirth,
      message: r.message,
      createdAt: r.createdAt,
      account: r.user && {
        id: r.user.id,
        email: r.user.email,
        role: r.user.role,
        profileCode: r.user.candidate?.profileCode ?? null,
        profilePhone: profilePhone(r.user.candidate?.contactPhone),
        dateOfBirthMatches: Boolean(r.dateOfBirth && r.user.candidate?.dateOfBirth === r.dateOfBirth),
      },
    })),
  });
}
