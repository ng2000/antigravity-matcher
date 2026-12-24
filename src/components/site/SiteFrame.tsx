import Link from "next/link";
import { APP_NAME, SUPPORT_EMAIL } from "@/lib/branding";
import { Logo } from "../ui/Logo";
import { BackLink } from "./BackLink";

export function SiteFooter() {
  return (
    <footer className="border-t border-stone-200 px-5 py-10 pb-[max(2.5rem,env(safe-area-inset-bottom))]">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-10 gap-y-6">
        <Logo />
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-3 text-[15px] text-stone-700">
          <Link href="/login?mode=register" className="hover:underline">Create a profile</Link>
          <Link href="/login" className="hover:underline">Sign in</Link>
          <Link href="/safety" className="hover:underline">Safety</Link>
          <Link href="/privacy" className="hover:underline">Privacy</Link>
          <Link href="/terms" className="hover:underline">Terms</Link>
          <Link href="/login?mode=register&as=bureau" className="hover:underline">For marriage bureaus</Link>
          <FooterContact className="hover:underline" />
        </nav>
        <p className="w-full text-sm text-stone-500">{APP_NAME} is a matrimonial service, meant only for people looking to marry. It is not a dating service.</p>
      </div>
    </footer>
  );
}

/** The support address when one is set, the contact page otherwise. */
export function FooterContact({ className }: { className: string }) {
  return SUPPORT_EMAIL ? <a href={`mailto:${SUPPORT_EMAIL}`} className={className}>Contact</a> : <Link href="/contact" className={className}>Contact</Link>;
}

export function DocumentPage({ title, updated, children }: { title: string; updated?: string; children: React.ReactNode }) {
  return (
    <>
      <header className="mx-auto max-w-3xl px-5 pt-[max(1.5rem,env(safe-area-inset-top))]">
        <Link href="/" aria-label={`${APP_NAME} home`}><Logo /></Link>
      </header>
      <main className="mx-auto max-w-3xl px-5 pb-16 pt-4">
        <BackLink />
        <h1 className="font-serif text-4xl sm:text-5xl">{title}</h1>
        {updated && <p className="mt-2 text-stone-500">Last updated {updated}</p>}
        <div className="mt-8 space-y-4 text-[17px] leading-relaxed text-stone-700 [&_h2]:pt-5 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-stone-900 [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-2">
          {children}
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

export function ContactLine() {
  return SUPPORT_EMAIL ? (
    <>write to <a className="link" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a></>
  ) : (
    <>use the <Link className="link" href="/contact">contact form</Link></>
  );
}
