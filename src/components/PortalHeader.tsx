"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { HeartHandshake, LogOut, ShieldCheck, Building2, User } from "lucide-react";
import { APP_NAME } from "@/lib/branding";

export function PortalHeader({
  userName,
  role,
  subtitle,
  activeTab,
}: {
  userName: string;
  role: "USER" | "BUREAU" | "ADMIN";
  subtitle?: string;
  activeTab?: string;
}) {
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  }

  const roleMeta = {
    USER: { label: "Dating Profile", icon: User, badge: "bg-brand-50 text-brand-700 border-brand-200" },
    BUREAU: { label: "Matchmaker Portal", icon: Building2, badge: "bg-amber-50 text-amber-800 border-amber-200" },
    ADMIN: { label: "Admin Console", icon: ShieldCheck, badge: "bg-slate-100 text-slate-800 border-slate-300" },
  }[role];

  const RoleIcon = roleMeta.icon;

  return (
    <header className="sticky top-0 z-30 border-b border-stone-200/80 bg-white/95 backdrop-blur no-print">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-brand-800 text-white shadow-sm">
              <HeartHandshake className="h-5 w-5" />
            </div>
            <div>
              <div className="font-serif text-lg font-bold leading-none text-stone-900">{APP_NAME}</div>
              <div className="text-[11px] font-medium text-stone-500">
                {subtitle || activeTab || "Dating & Connections"}
              </div>
            </div>
          </Link>
          <span
            className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold sm:inline-flex ${roleMeta.badge}`}
          >
            <RoleIcon className="h-3.5 w-3.5" />
            {roleMeta.label}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden text-right sm:block">
            <div className="text-sm font-semibold text-stone-900">{userName}</div>
            <div className="text-xs text-stone-500">{role}</div>
          </div>
          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </div>
    </header>
  );
}
