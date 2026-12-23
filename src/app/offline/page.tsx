"use client";

import Link from "next/link";
import { WifiOff, RefreshCw } from "lucide-react";
import { APP_NAME } from "@/lib/branding";

export default function OfflinePage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#faf7f5] px-6 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
        <WifiOff className="h-8 w-8" />
      </div>
      <h1 className="mt-5 font-serif text-2xl font-bold text-stone-900">
        You&apos;re offline
      </h1>
      <p className="mt-2 max-w-sm text-sm text-stone-600">
        {APP_NAME} needs an active internet connection to load live profiles, likes, and messages.
      </p>
      <div className="mt-6 flex gap-3">
        <button
          onClick={() => window.location.reload()}
          className="btn-primary text-xs"
        >
          <RefreshCw className="h-4 w-4" /> Retry Connection
        </button>
        <Link href="/" className="btn-secondary text-xs">
          Home
        </Link>
      </div>
    </div>
  );
}
