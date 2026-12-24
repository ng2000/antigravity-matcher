import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MemberApp } from "@/components/member/MemberApp";
import { dashboardPathForRole, getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { horoscopeView } from "@/lib/horoscope-fill";
import { withoutCoordinates } from "@/lib/privacy";
import { FIRST_RUN_STEPS, firstRunStep, missingForLive } from "@/lib/profile-tiers";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your matches" };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ step?: string | string[] }> }) {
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
  // Worked out without any outside lookup, so the horoscope can be drawn before the first save.
  const horoscope = await horoscopeView(candidate);
  // First run opens the step in the address, unless it is ahead of the first answer still missing.
  const asked = (await searchParams).step;
  const gap = missingForLive(candidate)[0]?.step;
  const allowed = FIRST_RUN_STEPS.indexOf(gap ?? "check");
  const at = FIRST_RUN_STEPS.findIndex((step) => step === asked);
  const firstStep = at >= 0 && at <= allowed ? FIRST_RUN_STEPS[at] : firstRunStep(candidate, photos.length);
  // Dates are not serialisable as-is by the client's types, so hand over plain JSON.
  return (
    <MemberApp
      email={user.email}
      initialProfile={{ ...withoutCoordinates(candidate), horoscope, photos, accountName: user.fullName, onboardedAt: candidate.onboardedAt?.toISOString() ?? null }}
      initialPreference={preference}
      firstStep={firstStep}
      resumed={asked === undefined}
    />
  );
}
