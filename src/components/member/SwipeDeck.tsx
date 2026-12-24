"use client";

import { Bookmark, Heart, ShieldCheck, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { activeLabel, formatHeightShort } from "@/lib/matching";
import { shownCommunity } from "@/lib/profile-tiers";
import { Photo, photoUrl } from "../PhotoGallery";
import type { ProfileActions } from "./ProfileSheet";
import type { Candidate } from "./types";

const THRESHOLD = 90;

const lockedFor = (c: Candidate) => c.blurPhotos && c.interest?.status !== "ACCEPTED";

function Face({ c, priority = false }: { c: Candidate; priority?: boolean }) {
  const met = c.criteria.filter((x) => x.met).length;
  return (
    <>
      <Photo photo={c.photos?.[0]} name={c.fullName} tone={c.avatarTone} locked={lockedFor(c)} priority={priority} />
      {activeLabel(c.lastActiveAt) && <span className="absolute right-3 top-3 rounded-full bg-black/50 px-2.5 py-1 text-xs font-medium text-white">{activeLabel(c.lastActiveAt)}</span>}
      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-5 pb-5 pt-24 text-left text-white">
        <span className="flex items-center gap-2 font-serif text-3xl leading-tight">
          {c.fullName}, {c.age}
          {c.verificationStatus === "VERIFIED" && <ShieldCheck className="h-5 w-5 shrink-0 text-marigold-soft" aria-label="Reviewed by Sutra" />}
        </span>
        {c.profession && <span className="mt-1 block text-base text-white/90">{c.profession}</span>}
        <span className="block text-sm text-white/80">{[formatHeightShort(c.heightCm), c.city, shownCommunity(c.community), c.guna ? `Guna ${c.guna.total}/${c.guna.max}` : ""].filter(Boolean).join(" · ")}</span>
        {c.criteria.length > 1 && (
          <span className="mt-3 block">
            <span className="flex gap-1" aria-hidden="true">
              {c.criteria.map((x) => <span key={x.key} className={`h-1.5 flex-1 rounded-full ${x.met ? "bg-marigold" : "bg-white/30"}`} />)}
            </span>
            <span className="mt-1.5 block text-sm text-white/85">Fits {met} of your {c.criteria.length} preferences</span>
          </span>
        )}
      </span>
    </>
  );
}

/** One profile at a time. Swipe right to send interest, left to pass; the buttons do the same. */
export function SwipeDeck({ items, actions, onOpen }: { items: Candidate[]; actions: ProfileActions; onOpen: (id: string) => void }) {
  const top = items[0];
  const next = items[1];
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [gone, setGone] = useState<{ id: string; direction: "left" | "right" } | null>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const swiped = useRef(false);
  const topId = top?.id;
  const busy = actions.busy;

  // The swiped card stays out of sight while its request runs. It only comes back to the
  // middle if the request fails; on success the next card takes its place.
  useEffect(() => {
    setDx(0);
    setGone(null);
  }, [topId]);
  useEffect(() => {
    if (busy === null) {
      setDx(0);
      setGone(null);
    }
  }, [busy]);

  // The next two photos are fetched before their cards are on top.
  const coming = items
    .slice(1, 3)
    .map((c) => (c.photos?.[0] ? photoUrl(c.photos[0].id, lockedFor(c), "thumb") : ""))
    .join(" ");
  useEffect(() => {
    for (const url of coming.split(" ")) if (url) new window.Image().src = url;
  }, [coming]);

  if (!top) return null;
  const received = top.interest?.direction === "received" && top.interest.status === "PENDING";

  function commit(direction: "left" | "right") {
    if (busy || gone) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setGone({ id: top.id, direction });
    setDx(0);
    window.setTimeout(() => (direction === "right" ? actions.onInterest(top) : actions.onPass(top)), still ? 0 : 180);
  }

  // Tied to the card it was set for, so the next card never inherits a swipe.
  const leaving = gone?.id === top.id ? gone.direction : null;
  const pull = Math.max(-1, Math.min(1, dx / THRESHOLD));
  const style = leaving
    ? { transform: `translateX(${leaving === "right" ? 130 : -130}%) rotate(${leaving === "right" ? 18 : -18}deg)`, opacity: 0, transition: "transform 200ms ease-in, opacity 200ms ease-in" }
    : { transform: `translateX(${dx}px) rotate(${dx / 22}deg)`, transition: dragging ? "none" : "transform 180ms ease-out" };

  return (
    // Clipped sideways so a card flying off never widens the page, which makes phones jump to the top.
    <div className="-mx-4 overflow-x-clip px-4">
    <div className="mx-auto w-full max-w-md">
      <div className="relative aspect-[4/5] max-h-[58vh] w-full">
        {next && (
          <div aria-hidden="true" className="card absolute inset-0 translate-y-2 scale-[0.96] overflow-hidden opacity-70">
            <Face c={next} />
          </div>
        )}
        <article
          key={top.id}
          className="card absolute inset-0 select-none overflow-hidden shadow-lift"
          style={{ ...style, touchAction: "pan-y" }}
          onPointerDown={(e) => {
            if (e.button !== 0 || busy || gone) return;
            drag.current = { x: e.clientX, y: e.clientY, moved: false };
            swiped.current = false;
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d) return;
            const mx = e.clientX - d.x;
            const my = e.clientY - d.y;
            if (!d.moved) {
              if (Math.abs(my) > 10 && Math.abs(my) > Math.abs(mx)) { drag.current = null; return; }
              if (Math.abs(mx) < 8) return;
              d.moved = true;
              swiped.current = true;
              setDragging(true);
              e.currentTarget.setPointerCapture(e.pointerId);
            }
            setDx(mx);
          }}
          onPointerUp={() => {
            const d = drag.current;
            drag.current = null;
            setDragging(false);
            if (!d?.moved) return;
            if (Math.abs(dx) >= THRESHOLD) commit(dx > 0 ? "right" : "left");
            else setDx(0);
          }}
          onPointerCancel={() => { drag.current = null; setDragging(false); setDx(0); }}
        >
          <button
            type="button"
            className="relative block h-full w-full"
            aria-label={`Open ${top.fullName}'s profile`}
            onClick={() => { if (swiped.current) { swiped.current = false; return; } onOpen(top.id); }}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") commit("right");
              else if (e.key === "ArrowLeft") commit("left");
            }}
            draggable={false}
          >
            <Face c={top} priority />
            {received && <span className="absolute left-3 top-3 rounded-full bg-marigold px-3 py-1 text-sm font-semibold text-plum-deep">Interested in you</span>}
            <span aria-hidden="true" style={{ opacity: Math.max(0, pull) }} className="absolute left-4 top-14 -rotate-12 rounded-lg border-2 border-emerald-300 bg-black/30 px-3 py-1 text-lg font-bold uppercase tracking-wide text-emerald-200">Interested</span>
            <span aria-hidden="true" style={{ opacity: Math.max(0, -pull) }} className="absolute right-4 top-14 rotate-12 rounded-lg border-2 border-white/80 bg-black/30 px-3 py-1 text-lg font-bold uppercase tracking-wide text-white">Not for me</span>
          </button>
        </article>
      </div>

      <div className="mt-5 flex items-center justify-center gap-5">
        <button type="button" onClick={() => commit("left")} disabled={busy !== null} aria-label={`Not for me: ${top.fullName}`} title="Not for me" className="flex h-14 w-14 items-center justify-center rounded-full border border-stone-300 bg-surface text-stone-700 shadow-sm transition-colors hover:bg-stone-100 disabled:opacity-50">
          <X className="h-6 w-6" />
        </button>
        <button type="button" onClick={() => actions.onSave(top)} disabled={busy !== null} aria-pressed={top.shortlisted} aria-label={top.shortlisted ? `Remove ${top.fullName} from saved` : `Save ${top.fullName}`} title={top.shortlisted ? "Saved" : "Save"} className="flex h-12 w-12 items-center justify-center rounded-full border border-stone-300 bg-surface text-stone-700 shadow-sm transition-colors hover:bg-stone-100 disabled:opacity-50">
          <Bookmark className={`h-5 w-5 ${top.shortlisted ? "fill-current text-brand-600" : ""}`} />
        </button>
        <button type="button" onClick={() => commit("right")} disabled={busy !== null} aria-label={`${received ? "Accept interest from" : "Send interest to"} ${top.fullName}`} title={received ? "Accept interest" : "Send interest"} className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-600 text-white shadow-sm transition-colors hover:bg-brand-700 disabled:opacity-50">
          <Heart className="h-6 w-6" />
        </button>
      </div>
      <p className="mt-3 text-center text-sm text-stone-600">Swipe right if you&rsquo;re interested, left to pass. Tap the photo for the full profile.<span className="hidden lg:inline"> The arrow keys work too.</span></p>
    </div>
    </div>
  );
}
