import type { Metadata } from "next";
import { Logo } from "@/components/ui/Logo";

export const metadata: Metadata = { title: "You're offline", robots: { index: false } };

// Inline, so it works from the service worker's cache even when no script file can be fetched.
const retry = `addEventListener("online",function(){location.reload()});document.getElementById("retry").onclick=function(e){e.preventDefault();location.reload()}`;

export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 px-6 text-center">
      <Logo />
      <h1 className="font-serif text-4xl">You&apos;re offline</h1>
      <p className="max-w-sm text-stone-600">Sutra needs a connection to load profiles and messages. Check your internet and try again.</p>
      {/* An empty address is the page being looked at, so this works as a plain link too. */}
      <a id="retry" href="" className="btn-primary">Try again</a>
      <script dangerouslySetInnerHTML={{ __html: retry }} />
    </main>
  );
}
