import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { PortalHeader } from "@/components/PortalHeader";
import { UserDashboardClient } from "@/components/UserDashboardClient";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role === "BUREAU") redirect("/bureau");
  if (user.role === "ADMIN") redirect("/admin");
  if (!user.candidate) redirect("/login");

  return (
    <div className="min-h-screen bg-[#faf7f5]">
      <PortalHeader
        userName={user.candidate.fullName}
        role="USER"
        subtitle={`${user.candidate.profileCode} • ${user.candidate.city}`}
      />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <UserDashboardClient
          initialProfile={{
            ...user.candidate,
            createdAt: user.candidate.createdAt.toISOString(),
            updatedAt: user.candidate.updatedAt.toISOString(),
          }}
          initialPreference={
            user.candidate.preference
              ? {
                  gender: user.candidate.preference.gender,
                  minAge: user.candidate.preference.minAge,
                  maxAge: user.candidate.preference.maxAge,
                  minHeightCm: user.candidate.preference.minHeightCm,
                  maxHeightCm: user.candidate.preference.maxHeightCm,
                  minIncomeLakhs: user.candidate.preference.minIncomeLakhs,
                  religions: user.candidate.preference.religions,
                  communities: user.candidate.preference.communities,
                  cities: user.candidate.preference.cities,
                  maritalStatuses: user.candidate.preference.maritalStatuses,
                  educations: user.candidate.preference.educations,
                  diets: user.candidate.preference.diets,
                  mustHaveReligion: user.candidate.preference.mustHaveReligion,
                  mustHaveLocation: user.candidate.preference.mustHaveLocation,
                }
              : null
          }
        />
      </main>
    </div>
  );
}
