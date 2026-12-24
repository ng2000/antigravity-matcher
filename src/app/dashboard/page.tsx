import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MemberApp } from "@/components/member/MemberApp";
import { dashboardPathForRole, getCurrentUser } from "@/lib/auth";
import { computeCompletionScore } from "@/lib/matching";
import { loginAddress } from "@/lib/next-path";
import { prisma } from "@/lib/prisma";
import { noteIfSlow, timed } from "@/lib/slow";
import { horoscopeView } from "@/lib/horoscope-fill";
import { withoutCoordinates } from "@/lib/privacy";
import { FIRST_RUN_STEPS, firstRunStep, missingForLive } from "@/lib/profile-tiers";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your matches" };

type Address = Record<"step" | "tab" | "chat" | "view", string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : null);

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Partial<Address>> }) {
  const started = Date.now();
  const user = await getCurrentUser();
  noteIfSlow("dashboard sign-in check", started);
  if (!user) redirect(loginAddress("/dashboard", await searchParams));
  if (user.role !== "USER") redirect(dashboardPathForRole(user.role));
  if (!user.candidate) redirect("/login");

  const { preference, ...candidate } = user.candidate;
  const photos = await prisma.candidatePhoto.findMany({
    where: { candidateId: candidate.id },
    select: { id: true, sortOrder: true, isPrimary: true },
    orderBy: { sortOrder: "asc" },
  });
  // Worked out without any outside lookup, so the horoscope can be drawn before the first save.
  const horoscope = await timed("dashboard horoscope", () => horoscopeView(candidate));
  // Two stored values are corrected when the code now works them out differently: the score (rows
  // from before the checklist hold the old formula, and ranking reads the column), and rashi,
  // nakshatra and manglik once the birth question is answered, so no typed value stays. When the
  // place cannot be resolved without the outside lookup, the object carries the stored values.
  const corrected: { completionScore?: number; rashi?: string | null; nakshatra?: string | null; manglik?: string | null } = {};
  const completionScore = computeCompletionScore(candidate, photos.length);
  if (completionScore !== candidate.completionScore) corrected.completionScore = completionScore;
  if (candidate.birthTimeStatus) {
    for (const key of ["rashi", "nakshatra", "manglik"] as const) {
      if ((horoscope[key] ?? null) !== (candidate[key] ?? null)) corrected[key] = horoscope[key] ?? null;
    }
  }
  if (Object.keys(corrected).length > 0) {
    await prisma.candidateProfile.update({ where: { id: candidate.id }, data: corrected });
    Object.assign(candidate, corrected);
  }
  // First run opens the step in the address, unless it is ahead of the first answer still missing.
  const address = await searchParams;
  const asked = address.step;
  const gap = missingForLive(candidate)[0]?.step;
  const allowed = FIRST_RUN_STEPS.indexOf(gap ?? "check");
  const at = FIRST_RUN_STEPS.findIndex((step) => step === asked);
  const firstStep = at >= 0 && at <= allowed ? FIRST_RUN_STEPS[at] : firstRunStep(candidate, photos.length);
  // One line per page load, with no personal data: it shows whether a slow load was slow here.
  console.log(`[page] dashboard ${Date.now() - started}ms`);
  // Dates are not serialisable as-is by the client's types, so hand over plain JSON.
  return (
    <MemberApp
      email={user.email}
      initialProfile={{ ...withoutCoordinates(candidate), horoscope, photos, accountName: user.fullName, onboardedAt: candidate.onboardedAt?.toISOString() ?? null }}
      initialPreference={preference}
      firstStep={firstStep}
      resumed={asked === undefined}
      initialTab={one(address.tab)}
      initialChat={one(address.chat)}
      initialView={one(address.view)}
    />
  );
}
