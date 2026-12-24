import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Check, EyeOff, Lock, Phone, Sparkles } from "lucide-react";
import { SiteFooter } from "@/components/site/SiteFrame";
import { StickyCta } from "@/components/site/StickyCta";
import { Logo } from "@/components/ui/Logo";
import { dashboardPathForRole, getCurrentUser } from "@/lib/auth";
import { APP_URL } from "@/lib/branding";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { alternates: { canonical: APP_URL } };

function SampleCard({ initial, tone, line, detail, className }: { initial: string; tone: string; line: string; detail: string; className: string }) {
  return (
    <div className={`absolute w-44 overflow-hidden rounded-2xl bg-white shadow-2xl sm:w-52 ${className}`}>
      <div className="flex aspect-[5/4] items-center justify-center" style={{ background: tone }}>
        <span className="font-serif text-6xl text-white/90">{initial}</span>
      </div>
      <div className="px-4 py-3 text-[#211423]">
        <p className="font-semibold">{line}</p>
        <p className="text-sm text-[#6d5e6e]">{detail}</p>
      </div>
    </div>
  );
}

const STEPS = [
  ["Write a real biodata", "Education, work, family and a few honest lines about you. A parent or sibling can create it with you."],
  ["See who fits, then send an interest", "Every profile shows which of your preferences it fits. Send an interest when someone feels right."],
  ["Talk once you both agree", "Chat and contact details open only when both sides accept. Either of you can end it at any time."],
];

const PROMISES = ["Free to join, match and chat", "Your number stays hidden until you both say yes", "Guna milan worked out from birth details"];

const QUESTIONS = [
  ["Is Sutra free?", "Yes. There are no paid plans. Joining, matching and chat are free."],
  ["Who can see my number and photos?", "Your phone and email stay hidden until you both say yes. You can blur your photos until a match."],
  ["Can I make a profile for my son or daughter?", "Yes. Choose who the profile is for when you start. It says who created it."],
  ["Do I need a horoscope?", "No. If your family uses horoscopes, give the birth time and place and Sutra works out the rest. If not, skip it."],
];

const REGISTER = "inline-flex min-h-[52px] items-center rounded-xl bg-marigold px-7 text-lg font-semibold text-plum-deep hover:bg-marigold-soft";

export default async function HomePage() {
  const user = await getCurrentUser();
  if (user) redirect(dashboardPathForRole(user.role));

  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-30 focus:rounded-xl focus:bg-surface focus:px-4 focus:py-3 focus:font-semibold focus:text-stone-900">Skip to content</a>
      <div className="on-plum bg-plum text-white">
        <header className="mx-auto flex max-w-6xl items-center justify-between px-5 pb-4 pt-[max(1.25rem,env(safe-area-inset-top))]">
          <Logo light />
          <Link href="/login" className="inline-flex min-h-[44px] items-center rounded-xl px-4 font-semibold hover:bg-white/10">Sign in</Link>
        </header>
      </div>
      <main id="main" tabIndex={-1}>
      <div className="on-plum overflow-hidden bg-plum text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-x-10 px-5 pb-16 pt-8 lg:grid-cols-[1.1fr_1fr] lg:pb-24 lg:pt-12">
          <div>
            <h1 className="max-w-xl font-serif text-[2.75rem] leading-[1.05] sm:text-6xl lg:text-7xl">Marriage begins with two people saying yes.</h1>
            <p className="mt-6 max-w-lg text-lg leading-relaxed text-white/85">Free matrimony for people serious about marriage. Create a biodata for yourself or your family, and talk only when both of you say yes.</p>
            <div className="mt-8">
              <Link id="hero-cta" href="/login?mode=register" className={REGISTER}>Create a profile</Link>
              <p className="mt-3 text-white/75">Free. No paid plans. Takes a few minutes.</p>
            </div>
          </div>
          <div className="relative mx-auto mt-12 h-[400px] w-full max-w-[460px] lg:mt-0 lg:h-[500px]" role="img" aria-label="Illustration: two sample biodata cards joined by a thread">
            <svg viewBox="0 0 460 500" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
              <path className="thread-draw" pathLength={1} d="M110 22C300 -30 470 60 400 150S90 230 60 330S190 520 250 420S330 330 348 288" fill="none" stroke="#f2a31b" strokeWidth="4" strokeLinecap="round" />
            </svg>
            <SampleCard initial="A" tone="linear-gradient(160deg,#0f6b62,#0a3a3c)" line="Architect, 29" detail="Pune, speaks Marathi" className="left-0 top-2 -rotate-3" />
            <SampleCard initial="R" tone="linear-gradient(160deg,#b4541a,#5c2410)" line="Physician, 31" detail="Nagpur, speaks Marathi" className="bottom-2 right-0 rotate-2" />
            <svg viewBox="0 0 460 500" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
              <circle cx="110" cy="22" r="8" fill="#f2a31b" />
              <circle cx="348" cy="288" r="8" fill="#f2a31b" />
            </svg>
          </div>
        </div>
        <ul className="mx-auto grid max-w-6xl gap-3 border-t border-white/15 px-5 py-6 sm:grid-cols-3">
          {PROMISES.map((text) => (
            <li key={text} className="flex items-start gap-3"><Check className="mt-0.5 h-5 w-5 shrink-0 text-marigold" aria-hidden="true" />{text}</li>
          ))}
        </ul>
      </div>

      <section className="mx-auto max-w-6xl px-5 py-20">
        <h2 className="max-w-2xl font-serif text-4xl sm:text-5xl">How it works</h2>
        <ol className="relative mt-12 grid gap-10 md:grid-cols-3">
          <span className="absolute bottom-6 left-5 top-5 w-0.5 bg-marigold md:bottom-auto md:left-0 md:right-[28%] md:h-0.5 md:w-auto" aria-hidden="true" />
          {STEPS.map(([title, text], i) => (
            <li key={title} className="relative pl-16 md:pl-0">
              <span className="absolute left-0 top-0 flex h-10 w-10 items-center justify-center rounded-full border-2 border-marigold bg-canvas font-semibold md:static">{i + 1}</span>
              <h3 className="text-xl font-semibold md:mt-5">{title}</h3>
              <p className="mt-2 max-w-sm leading-relaxed text-stone-600">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="bg-surface">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 lg:grid-cols-2 lg:items-center">
          <div>
            <h2 className="font-serif text-4xl sm:text-5xl">You decide who sees what</h2>
            <p className="mt-4 max-w-lg text-lg leading-relaxed text-stone-600">Privacy settings are part of creating your profile, and you can change them any day. Block or report anyone from their profile or your chat.</p>
            <p className="mt-4 max-w-lg leading-relaxed text-stone-600">A &quot;Reviewed by Sutra&quot; badge means our team has read the profile and looked at its photos. It is not an identity check.</p>
          </div>
          <ul className="card divide-y divide-stone-200 px-5 sm:px-6">
            {[
              { icon: Phone, title: "Phone and email", state: "Hidden until you match" },
              { icon: EyeOff, title: "Photos", state: "Blur them until you match" },
              { icon: Lock, title: "Date of birth", state: "Others see only your age until a match" },
              { icon: Check, title: "Marriage bureaus", state: "Allow introductions, or don't" },
              { icon: Sparkles, title: "Horoscope", state: "Shared only if you turn it on" },
            ].map(({ icon: Icon, title, state }) => (
              <li key={title} className="flex items-center gap-4 py-5">
                <Icon className="h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />
                <span className="flex min-w-0 flex-1 flex-col sm:flex-row sm:justify-between sm:gap-4">
                  <span className="font-semibold">{title}</span>
                  <span className="text-stone-600 sm:text-right">{state}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-5 py-20">
        <h2 className="font-serif text-4xl sm:text-5xl">Questions</h2>
        <div className="mt-8 divide-y divide-stone-200 border-y border-stone-200">
          {QUESTIONS.map(([question, answer]) => (
            <details key={question}>
              <summary className="min-h-[56px] cursor-pointer py-4 text-lg font-semibold">{question}</summary>
              <p className="pb-5 leading-relaxed text-stone-600">{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="on-plum bg-plum px-5 py-16 text-center text-white">
        <h2 className="font-serif text-4xl sm:text-5xl">Ready to begin?</h2>
        <Link href="/login?mode=register" className={`mt-8 ${REGISTER}`}>Create a profile</Link>
        <p className="mt-3 text-white/75">Free. For yourself, or for family.</p>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-12">
        <div className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-center">
          <div>
            <h2 className="text-xl font-semibold">Run a marriage bureau?</h2>
            <p className="mt-2 max-w-2xl leading-relaxed text-stone-600">Manage your clients&apos; biodata, search members who allow bureau introductions, and keep family conversations in one pipeline. Every bureau is reviewed by our team before it can see the directory.</p>
          </div>
          <Link href="/login?mode=register&as=bureau" className="btn-secondary min-h-[48px] justify-self-start px-6">Register your bureau</Link>
        </div>
      </section>
      </main>
      {/* Room for the bar, so it never covers the last links. */}
      <div className="pb-16 sm:pb-0">
        <SiteFooter />
      </div>
      <StickyCta after="hero-cta" />
    </>
  );
}
