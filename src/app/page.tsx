import Link from "next/link";
import { redirect } from "next/navigation";
import { dashboardPathForRole, getCurrentUser } from "@/lib/auth";
import {
  HeartHandshake,
  Sparkles,
  FileText,
  Lock,
  Search,
  MessageSquareHeart,
  CheckCircle2,
} from "lucide-react";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getCurrentUser();
  if (user) redirect(dashboardPathForRole(user.role));

  return (
    <div className="min-h-screen bg-[#faf7f5]">
      <header className="border-b border-stone-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-brand-800 text-white shadow-sm">
              <HeartHandshake className="h-5 w-5" />
            </div>
            <div>
              <span className="font-serif text-xl font-bold text-stone-900">Sutra</span>
              <p className="text-[11px] font-medium text-stone-500">
                Matchmaking &amp; Bureau Network
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/login" className="btn-secondary py-2 text-xs">
              Sign In
            </Link>
            <Link href="/login?mode=register" className="btn-primary py-2 text-xs">
              Get Started
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 pb-20 pt-14">
        <section className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
            <Sparkles className="h-3.5 w-3.5" /> One Unified Platform • Three Purpose-Built Portals
          </span>
          <h1 className="mt-5 font-serif text-4xl font-bold tracking-tight text-stone-900 sm:text-5xl">
            Modern matchmaking built for <span className="text-brand-700">individuals</span>,{" "}
            <span className="text-amber-700">marriage bureaus</span>, and{" "}
            <span className="text-slate-700">trust teams</span>.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-stone-600 sm:text-lg">
            Like Jeevansathi and Shaadi.com for candidates—paired with an upper-level workspace where verified marriage bureaus search directories, save preference presets, manage offline clients, and send introductions safely.
          </p>
        </section>

        <section className="mt-12 grid gap-6 rounded-3xl border border-stone-200 bg-white p-8 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Search,
              title: "Smart Matching Engine",
              desc: "Weighted preference scoring ranks candidates by age, height, community, city, income, and diet.",
            },
            {
              icon: FileText,
              title: "Bureau Directory & PDF",
              desc: "Search by name or ID, save client presets, track follow-up pipelines, and export clean biodata PDFs.",
            },
            {
              icon: Lock,
              title: "Privacy & Consent First",
              desc: "Phone/email stay hidden until mutual match; users control photo blur and bureau discoverability.",
            },
            {
              icon: MessageSquareHeart,
              title: "Verified Connections",
              desc: "Admin KYC approvals for bureaus, profile moderation, mutual-match chat, and full audit logging.",
            },
          ].map((f) => {
            const Icon = f.icon;
            return (
              <div key={f.title}>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-3 font-semibold text-stone-900">{f.title}</h3>
                <p className="mt-1 text-sm text-stone-600">{f.desc}</p>
              </div>
            );
          })}
        </section>

        <section className="mt-10 flex flex-wrap items-center justify-center gap-6 text-xs font-medium text-stone-500">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" /> PostgreSQL-backed profile management
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Role-based access control across 3 portals
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Print-ready Biodata PDF exports
          </span>
        </section>
      </main>
    </div>
  );
}
