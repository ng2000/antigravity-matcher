import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { PortalHeader } from "@/components/PortalHeader";
import { BureauDashboardClient } from "@/components/BureauDashboardClient";

export const dynamic = "force-dynamic";

export default async function BureauPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role === "USER") redirect("/dashboard");
  if (user.role === "ADMIN") redirect("/admin");
  if (!user.bureau) redirect("/login");

  return (
    <div className="min-h-screen bg-[#faf7f5]">
      <PortalHeader
        userName={user.fullName}
        role="BUREAU"
        subtitle={`${user.bureau.businessName} • ${user.bureau.city}`}
      />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <BureauDashboardClient
          bureau={{
            id: user.bureau.id,
            businessName: user.bureau.businessName,
            city: user.bureau.city,
            state: user.bureau.state,
            licenseNumber: user.bureau.licenseNumber,
            approvalStatus: user.bureau.approvalStatus,
            planTier: user.bureau.planTier,
            description: user.bureau.description,
            contactPhone: user.bureau.contactPhone,
            contactEmail: user.bureau.contactEmail,
          }}
        />
      </main>
    </div>
  );
}
