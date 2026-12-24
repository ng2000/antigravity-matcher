import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminApp } from "@/components/admin/AdminApp";
import { dashboardPathForRole, getCurrentUser } from "@/lib/auth";
import { loginAddress } from "@/lib/next-path";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin", robots: { index: false } };

export default async function AdminPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await getCurrentUser();
  if (!user) redirect(loginAddress("/admin", await searchParams));
  if (user.role !== "ADMIN") redirect(dashboardPathForRole(user.role));
  return <AdminApp adminId={user.id} userName={user.fullName} email={user.email} />;
}
