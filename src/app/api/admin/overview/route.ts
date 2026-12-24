import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { calcAge } from "@/lib/matching";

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
  const pick = (key: string, allowed: string[]) => {
    const value = searchParams.get(key) || "";
    return allowed.includes(value) ? value : null;
  };
  const bureausStatus = pick("bureausStatus", ["PENDING", "APPROVED", "REJECTED"]);
  const bureauWhere: Prisma.BureauProfileWhereInput = bureausStatus ? { approvalStatus: bureausStatus } : {};
  const reportsStatus = pick("reportsStatus", ["OPEN", "RESOLVED", "DISMISSED"]);
  const reportWhere: Prisma.ReportWhereInput = reportsStatus ? { status: reportsStatus } : {};
  const queue = pick("candidatesStatus", ["PENDING", "VERIFIED", "FLAGGED", "SUSPENDED"]);
  const search = (searchParams.get("candidatesQ") || "").trim().slice(0, 100);
  const contains = { contains: search, mode: "insensitive" as const };
  const awaitingReview: Prisma.CandidateProfileWhereInput = { verificationStatus: "PENDING", onboardedAt: { not: null }, profileStatus: { not: "SUSPENDED" } };
  const candidateWhere: Prisma.CandidateProfileWhereInput = {
    ...(queue === "PENDING" ? awaitingReview : queue === "SUSPENDED" ? { profileStatus: "SUSPENDED" } : queue ? { verificationStatus: queue } : {}),
    ...(search ? { OR: [{ fullName: contains }, { profileCode: contains }, { city: contains }] } : {}),
  };
  const [totalUsers, totalCandidates, totalBureaus, pendingBureaus, totalInterests, mutualMatches, openReports, totalReports, totalAuditLogs, pendingProfiles, matchingBureaus, matchingCandidates, openRequests] = await Promise.all([
    prisma.user.count({ where: { role: "USER" } }),
    prisma.candidateProfile.count(),
    prisma.bureauProfile.count(),
    prisma.bureauProfile.count({ where: { approvalStatus: "PENDING" } }),
    prisma.interest.count(),
    prisma.interest.count({ where: { status: "ACCEPTED" } }),
    prisma.report.count({ where: { status: "OPEN" } }),
    prisma.report.count({ where: reportWhere }),
    prisma.auditLog.count(),
    prisma.candidateProfile.count({ where: awaitingReview }),
    prisma.bureauProfile.count({ where: bureauWhere }),
    prisma.candidateProfile.count({ where: candidateWhere }),
    prisma.supportRequest.count({ where: { status: "OPEN" } }),
  ]);
  const pages = {
    bureaus: Math.min(parsePage(searchParams.get("bureausPage")), Math.max(1, Math.ceil(matchingBureaus / PAGE_SIZE))),
    candidates: Math.min(parsePage(searchParams.get("candidatesPage")), Math.max(1, Math.ceil(matchingCandidates / PAGE_SIZE))),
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
      where: bureauWhere,
      include: {
        user: { select: { email: true, fullName: true } },
        _count: { select: { clients: true, interestsSent: true, notes: true } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (pages.bureaus - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.candidateProfile.findMany({
      where: candidateWhere,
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
        dateOfBirth: true,
        avatarTone: true,
        photos: { select: { id: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], take: 1 },
      },
      // The waiting queue is worked from the oldest; every other list shows the newest first.
      orderBy: queue === "PENDING" ? [{ createdAt: "asc" }, { id: "asc" }] : [{ createdAt: "desc" }, { id: "desc" }],
      skip: (pages.candidates - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.report.findMany({
      where: reportWhere,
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

  // Earlier reports about the same profiles, so a repeat is seen for what it is.
  const history = await prisma.report.findMany({
    where: { reportedCandidateId: { in: reports.map((r) => r.reportedCandidateId) } },
    select: { id: true, reportedCandidateId: true, reason: true, status: true, resolutionNote: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({
    kpis: {
      totalUsers,
      totalCandidates,
      totalBureaus,
      pendingBureaus,
      totalInterests,
      mutualMatches,
      openReports,
      pendingProfiles,
      openRequests,
    },
    bureaus,
    candidates: candidates.map(({ dateOfBirth, ...c }) => ({ ...c, age: calcAge(dateOfBirth) })),
    reports: reports.map((r) => ({ ...r, earlier: history.filter((h) => h.reportedCandidateId === r.reportedCandidateId && h.createdAt < r.createdAt) })),
    auditLogs,
    pagination: {
      pageSize: PAGE_SIZE,
      bureaus: { page: pages.bureaus, total: matchingBureaus },
      candidates: { page: pages.candidates, total: matchingCandidates },
      reports: { page: pages.reports, total: totalReports },
      audit: { page: pages.audit, total: totalAuditLogs },
    },
  });
}
