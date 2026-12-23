import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MemberApp } from "@/components/member/MemberApp";
import { dashboardPathForRole, getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your matches" };

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "USER") redirect(dashboardPathForRole(user.role));
  if (!user.candidate) redirect("/login");

  const { preference, ...candidate } = user.candidate;
  const photos = await prisma.candidatePhoto.findMany({
    where: { candidateId: candidate.id },
    select: { id: true, sortOrder: true, isPrimary: true },
    orderBy: { sortOrder: "asc" },
  });
  // Dates are not serialisable as-is by the client's types, so hand over plain JSON.
  return (
    <MemberApp
      email={user.email}
      initialProfile={{ ...candidate, photos, onboardedAt: candidate.onboardedAt?.toISOString() ?? null }}
      initialPreference={preference}
    />
  );
}
