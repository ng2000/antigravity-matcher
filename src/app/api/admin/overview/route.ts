import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export const runtime = "nodejs";
const PAGE_SIZE = 25;

function parsePage(value: string | null): number {
  const parsed = Number.parseInt(value || "1", 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? Math.min(parsed, 100000) : 1;
}

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const [totalUsers, totalCandidates, totalBureaus, pendingBureaus, totalInterests, mutualMatches, openReports, totalReports, totalAuditLogs] = await Promise.all([
    prisma.user.count({ where: { role: "USER" } }),
    prisma.candidateProfile.count(),
    prisma.bureauProfile.count(),
    prisma.bureauProfile.count({ where: { approvalStatus: "PENDING" } }),
    prisma.interest.count(),
    prisma.interest.count({ where: { status: "ACCEPTED" } }),
    prisma.report.count({ where: { status: "OPEN" } }),
    prisma.report.count(),
    prisma.auditLog.count(),
  ]);
  const pages = {
    bureaus: Math.min(parsePage(searchParams.get("bureausPage")), Math.max(1, Math.ceil(totalBureaus / PAGE_SIZE))),
    candidates: Math.min(parsePage(searchParams.get("candidatesPage")), Math.max(1, Math.ceil(totalCandidates / PAGE_SIZE))),
    reports: Math.min(parsePage(searchParams.get("reportsPage")), Math.max(1, Math.ceil(totalReports / PAGE_SIZE))),
    audit: Math.min(parsePage(searchParams.get("auditPage")), Math.max(1, Math.ceil(totalAuditLogs / PAGE_SIZE))),
  };
  const [
    bureaus,
    candidates,
    reports,
    auditLogs,
  ] = await Promise.all([
    prisma.bureauProfile.findMany({
      include: {
        user: { select: { email: true, fullName: true } },
        _count: { select: { clients: true, interestsSent: true, notes: true } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (pages.bureaus - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.candidateProfile.findMany({
      select: {
        id: true,
        profileCode: true,
        fullName: true,
        gender: true,
        city: true,
        religion: true,
        community: true,
        managedByLabel: true,
        visibleToBureaus: true,
        verificationStatus: true,
        profileStatus: true,
        managedByBureau: { select: { businessName: true } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (pages.candidates - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.report.findMany({
      include: {
        reporter: { select: { fullName: true, role: true } },
        reportedCandidate: { select: { id: true, profileCode: true, fullName: true, verificationStatus: true, profileStatus: true } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (pages.reports - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.auditLog.findMany({
      include: { actor: { select: { fullName: true } } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (pages.audit - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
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
    pagination: {
      pageSize: PAGE_SIZE,
      bureaus: { page: pages.bureaus, total: totalBureaus },
      candidates: { page: pages.candidates, total: totalCandidates },
      reports: { page: pages.reports, total: totalReports },
      audit: { page: pages.audit, total: totalAuditLogs },
    },
  });
}
