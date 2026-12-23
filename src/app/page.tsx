import { redirect } from "next/navigation";
import { dashboardPathForRole, getCurrentUser } from "@/lib/auth";
import { AuthNavigation } from "@/components/AuthNavigation";
import { APP_NAME } from "@/lib/branding";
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
              <span className="font-serif text-xl font-bold text-stone-900">{APP_NAME}</span>
              <p className="text-[11px] font-medium text-stone-500">
                Dating, at your pace
              </p>
            </div>
          </div>
          <AuthNavigation />
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 pb-20 pt-14">
        <section className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
            <Sparkles className="h-3.5 w-3.5" /> Real people • Meaningful connections
          </span>
          <h1 className="mt-5 font-serif text-4xl font-bold tracking-tight text-stone-900 sm:text-5xl">
            Meet someone who feels <span className="text-brand-700">right for you</span>.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-stone-600 sm:text-lg">
            Explore profiles, swipe when you feel a spark, and start a conversation when the interest is mutual. You choose what to share and when.
          </p>
        </section>

        <section className="mt-12 grid gap-6 rounded-3xl border border-stone-200 bg-white p-8 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Search,
              title: "Discover your way",
              desc: "Swipe through profiles selected around your preferences and the details that matter to you.",
            },
            {
              icon: FileText,
              title: "A mutual spark",
              desc: "Show interest in someone. When they feel the same, your private chat is ready.",
            },
            {
              icon: Lock,
              title: "Privacy comes first",
              desc: "Keep your contact details private, control profile visibility, and connect only when you choose.",
            },
            {
              icon: MessageSquareHeart,
              title: "People, not pressure",
              desc: "Pass or like at your own pace. Your choices stay in your hands.",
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
            <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Verified profiles and privacy controls
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Private chat after mutual interest
          </span>
        </section>
      </main>
    </div>
  );
}
