import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export const runtime = "nodejs";

export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const [
    totalUsers,
    totalCandidates,
    totalBureaus,
    pendingBureaus,
    totalInterests,
    mutualMatches,
    openReports,
    bureaus,
    candidates,
    reports,
    auditLogs,
  ] = await Promise.all([
    prisma.user.count({ where: { role: "USER" } }),
    prisma.candidateProfile.count(),
    prisma.bureauProfile.count(),
    prisma.bureauProfile.count({ where: { approvalStatus: "PENDING" } }),
    prisma.interest.count(),
    prisma.interest.count({ where: { status: "ACCEPTED" } }),
    prisma.report.count({ where: { status: "OPEN" } }),
    prisma.bureauProfile.findMany({
      include: {
        user: { select: { email: true, fullName: true } },
        _count: { select: { clients: true, interestsSent: true, notes: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.candidateProfile.findMany({
      include: {
        managedByBureau: { select: { businessName: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.report.findMany({
      include: {
        reporter: { select: { fullName: true, email: true, role: true } },
        reportedCandidate: { select: { id: true, profileCode: true, fullName: true, verificationStatus: true, profileStatus: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.auditLog.findMany({
      include: { actor: { select: { fullName: true, email: true } } },
      orderBy: { createdAt: "desc" },
      take: 40,
    }),
  ]);

  return NextResponse.json({
    kpis: {
      totalUsers,
      totalCandidates,
      totalBureaus,
      pendingBureaus,
      totalInterests,
      mutualMatches,
      openReports,
    },
    bureaus,
    candidates,
    reports,
    auditLogs,
  });
}
