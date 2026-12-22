import { redirect } from "next/navigation";
import { dashboardPathForRole, getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function LoginLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await getCurrentUser();
  if (user) redirect(dashboardPathForRole(user.role));

  return children;
}
