import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/ui/Logo";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 px-6 text-center">
      <Logo />
      <h1 className="font-serif text-4xl">This page doesn&apos;t exist</h1>
      <p className="text-stone-600">The link may be old or mistyped.</p>
      <Link href="/" className="btn-primary">Go to Sutra</Link>
    </main>
  );
}
