import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BureauApp } from "@/components/bureau/BureauApp";
import { dashboardPathForRole, getCurrentUser } from "@/lib/auth";
import { loginAddress } from "@/lib/next-path";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Bureau workspace" };

export default async function BureauPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await getCurrentUser();
  if (!user) redirect(loginAddress("/bureau", await searchParams));
  if (user.role !== "BUREAU") redirect(dashboardPathForRole(user.role));
  if (!user.bureau) redirect("/login");
  const { id, businessName, city, state, licenseNumber, approvalStatus, description, contactPhone, contactEmail } = user.bureau;
  return (
    <BureauApp
      userName={user.fullName}
      email={user.email}
      initialBureau={{ id, businessName, city, state, licenseNumber, approvalStatus, description, contactPhone, contactEmail }}
    />
  );
}
