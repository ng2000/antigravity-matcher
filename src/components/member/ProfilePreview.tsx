"use client";

import { useCallback, useEffect, useState } from "react";
import { messageOf, request } from "@/lib/client";
import { ErrorState, Segmented, Spinner } from "../ui";
import { ProfileBody } from "./ProfileSheet";
import type { Candidate } from "./types";

type View = "before" | "after";

const HELPER: Record<View, string> = {
  before: "This is what members see before a match.",
  after: "This is what a person sees after you both accept.",
};

/** The member's profile as others get it, built by the server with the real privacy rules. */
export function ProfilePreview() {
  const [view, setView] = useState<View>("before");
  const [shown, setShown] = useState<{ view: View; candidate: Candidate } | null>(null);
  const [error, setError] = useState("");

  const load = useCallback((next: View, signal?: AbortSignal) => {
    setError("");
    request<{ candidate: Candidate }>(`/api/profile/preview?match=${next === "after" ? 1 : 0}`, { signal })
      .then(({ candidate }) => { if (!signal?.aborted) setShown({ view: next, candidate }); })
      .catch((err) => { if (!signal?.aborted) setError(messageOf(err)); });
  }, []);

  useEffect(() => {
    const abort = new AbortController();
    load(view, abort.signal);
    return () => abort.abort();
  }, [view, load]);

  // A reply for the other view is never shown under this one's line.
  const c = shown?.view === view ? shown.candidate : null;
  const matched = view === "after";
  return (
    <>
      <div className="space-y-2 p-5 pb-3 sm:px-6">
        <Segmented label="View" value={view} onChange={setView} options={[{ value: "before", label: "Before a match" }, { value: "after", label: "After a match" }]} />
        <p className="text-sm text-stone-600" aria-live="polite">{HELPER[view]}</p>
      </div>
      {error ? (
        <div className="p-5"><ErrorState message={error} onRetry={() => load(view)} /></div>
      ) : c ? (
        <ProfileBody key={view} c={c} matched={matched} locked={c.blurPhotos && !matched} />
      ) : (
        <div className="flex min-h-[50dvh] items-center justify-center text-brand-600"><Spinner /></div>
      )}
    </>
  );
}
