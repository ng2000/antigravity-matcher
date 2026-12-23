"use client";

import { Logo } from "@/components/ui/Logo";

export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 px-6 text-center">
      <Logo />
      <h1 className="font-serif text-4xl">You&apos;re offline</h1>
      <p className="max-w-sm text-stone-600">Sutra needs a connection to load profiles and messages. Check your internet and try again.</p>
      <button type="button" onClick={() => window.location.reload()} className="btn-primary">Try again</button>
    </main>
  );
}
