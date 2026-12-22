import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { PortalHeader } from "@/components/PortalHeader";
import { AdminDashboardClient } from "@/components/AdminDashboardClient";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role === "USER") redirect("/dashboard");
  if (user.role === "BUREAU") redirect("/bureau");

  return (
    <div className="min-h-screen bg-[#faf7f5]">
      <PortalHeader
        userName={user.fullName}
        role="ADMIN"
        subtitle="Platform Governance, Trust & Audit"
      />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <AdminDashboardClient currentAdminId={user.id} />
      </main>
    </div>
  );
}
