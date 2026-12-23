"use client";

import { useEffect } from "react";
import { Logo } from "@/components/ui/Logo";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 px-6 text-center">
      <Logo />
      <h1 className="font-serif text-4xl">Something broke on our side</h1>
      <p className="max-w-md text-stone-600">Nothing you entered elsewhere is lost. Try again, and if it keeps happening tell us{error.digest ? ` the code ${error.digest}` : ""}.</p>
      <button type="button" onClick={reset} className="btn-primary">Try again</button>
    </main>
  );
}
