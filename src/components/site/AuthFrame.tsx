import Link from "next/link";
import { APP_NAME } from "@/lib/branding";
import { Logo } from "../ui/Logo";

export function AuthFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <aside className="on-plum hidden flex-col justify-between bg-plum p-10 text-white lg:flex">
        <Link href="/" className="w-fit" aria-label={`${APP_NAME} home`}><Logo light /></Link>
        <div>
          <svg viewBox="0 0 360 120" className="mb-8 w-full max-w-sm" aria-hidden="true">
            <path className="thread-draw" pathLength={1} d="M6 90C70 120 90 10 150 40s60 80 120 40 50-60 84-50" fill="none" stroke="#f2a31b" strokeWidth="3" strokeLinecap="round" />
            <circle cx="150" cy="40" r="9" fill="#fff" /><circle cx="270" cy="80" r="9" fill="#fff" />
          </svg>
          <p className="max-w-sm font-serif text-4xl leading-tight">Your number stays private until you both say yes.</p>
        </div>
        <p className="text-sm text-white/70">For people looking to marry.</p>
      </aside>
      <main className="flex flex-col px-5 pb-10 pt-[max(1.25rem,env(safe-area-inset-top))]">
        <Link href="/" className="w-fit lg:hidden" aria-label={`${APP_NAME} home`}><Logo /></Link>
        <div className="mx-auto my-auto w-full max-w-md py-8">{children}</div>
      </main>
    </div>
  );
}
