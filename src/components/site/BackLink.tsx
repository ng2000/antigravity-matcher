"use client";

import { ArrowLeft } from "lucide-react";

/** Back from a public page to where the reader was, or to the member's Settings when there is nowhere. */
export function BackLink() {
  return (
    <a
      href="/dashboard?tab=you&view=settings"
      className="btn-quiet no-print -ml-4 mb-4"
      onClick={(e) => {
        if (window.history.length <= 1) return;
        e.preventDefault();
        window.history.back();
      }}
    >
      <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back
    </a>
  );
}
