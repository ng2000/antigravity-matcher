"use client";

import { Bookmark, ClipboardCheck, Heart, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { activeLabel, formatHeightShort } from "@/lib/matching";
import { shownCommunity } from "@/lib/profile-tiers";
import { Photo, photoUrl } from "../PhotoGallery";
import { stored } from "./Checklist";
import type { ProfileActions } from "./ProfileSheet";
import type { Candidate } from "./types";

const THRESHOLD = 90;
const HINT_KEY = "sutra:swipeHint";
const chip = "rounded-full bg-black/65 px-2.5 py-1 text-xs font-medium text-white";

/** The chips over a card's cover photo: interest, blur and how many photos there are. */
export function PhotoChips({ c, likesId }: { c: Candidate; likesId?: string }) {
  const likesMe = c.interest?.direction === "received" && c.interest.status === "PENDING";
  const count = c.photos?.length ?? 0;
  const blurred = count > 0 && c.blurPhotos && c.interest?.status !== "ACCEPTED";
  return (
    <span className="pointer-events-none absolute left-3 top-3 flex flex-col items-start gap-1.5">
      {likesMe && <span id={likesId} className="rounded-full bg-marigold px-3 py-1 text-sm font-semibold text-plum-deep">Interested in you</span>}
      {blurred && <span className={chip}>Photo blurred until a match</span>}
      {count > 1 && <span className={chip}>1 of {count}</span>}
    </span>
  );
}

const lockedFor = (c: Candidate) => c.blurPhotos && c.interest?.status !== "ACCEPTED";

function Face({ c, priority = false }: { c: Candidate; priority?: boolean }) {
  const met = c.criteria.filter((x) => x.met).length;
  return (
    <>
      <Photo photo={c.photos?.[0]} name={c.fullName} tone={c.avatarTone} locked={lockedFor(c)} priority={priority} />
      {activeLabel(c.lastActiveAt) && <span className="absolute right-3 top-3 rounded-full bg-black/50 px-2.5 py-1 text-xs font-medium text-white">{activeLabel(c.lastActiveAt)}</span>}
      <PhotoChips c={c} />
      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-5 pb-4 pt-16 text-left text-white sm:pb-5 sm:pt-24">
        <span className="flex items-center gap-2 font-serif text-2xl leading-tight sm:text-3xl">
          {c.fullName}, {c.age}
          {c.verificationStatus === "VERIFIED" && (
            <>
              <span className="shrink-0" title="Reviewed by Sutra"><ClipboardCheck className="h-5 w-5 text-marigold-soft" aria-hidden="true" /></span>
              <span className="sr-only">, Reviewed by Sutra</span>
            </>
          )}
        </span>
        {c.profession && <span className="mt-1 block text-base text-white/90">{c.profession}</span>}
        <span className="block text-sm text-white/80">{[formatHeightShort(c.heightCm), c.city, shownCommunity(c.community), c.guna ? `Guna ${c.guna.total}/${c.guna.max}` : ""].filter(Boolean).join(" · ")}</span>
        {c.criteria.length > 1 && (
          <span className="mt-2 block sm:mt-3">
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
export function SwipeDeck({ items, actions, onOpen }: { items: Candidate[]; actions: (c: Candidate) => ProfileActions; onOpen: (id: string) => void }) {
  const top = items[0];
  const next = items[1];
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [gone, setGone] = useState<{ id: string; direction: "left" | "right" } | null>(null);
  const [hint, setHint] = useState(false);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const swiped = useRef(false);
  const card = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);
  const topId = top?.id;

  useEffect(() => {
    setDx(0);
    setGone(null);
    // Someone using the keys or the buttons carries on from the next card.
    if (refocus.current) card.current?.focus({ preventScroll: true });
    refocus.current = false;
  }, [topId]);
  useEffect(() => {
    if (stored(HINT_KEY)) return;
    setHint(true);
    try {
      window.localStorage.setItem(HINT_KEY, "1");
    } catch {}
  }, []);

  // The next two photos are fetched before their cards are on top.
  const coming = items
    .slice(1, 3)
    .map((c) => (c.photos?.[0] ? photoUrl(c.photos[0].id, lockedFor(c), "thumb") : ""))
    .join(" ");
  useEffect(() => {
    for (const url of coming.split(" ")) if (url) new window.Image().src = url;
  }, [coming]);

  if (!top) return null;
  const act = actions(top);
  const busy = act.busy !== null;
  const received = top.interest?.direction === "received" && top.interest.status === "PENDING";
  const noRight = Boolean(act.blocked) || Boolean(!received && act.limited);

  function commit(direction: "left" | "right", fromKeys = false) {
    if (busy || gone) return;
    setHint(false);
    if (direction === "right" && (noRight || received)) {
      setDx(0);
      // Accepting asks first, so the card stays where it is.
      if (!noRight) act.onInterest(top);
      return;
    }
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    refocus.current = fromKeys;
    setGone({ id: top.id, direction });
    setDx(0);
    window.setTimeout(() => {
      if (direction === "right") act.onInterest(top);
      else if (received && act.onDecline) act.onDecline(top);
      else act.onPass(top);
    }, still ? 0 : 180);
  }

  // Tied to the card it was set for, so the next card never inherits a swipe.
  const leaving = gone?.id === top.id ? gone.direction : null;
  const pull = Math.max(-1, Math.min(1, dx / THRESHOLD));
  const style = leaving
    ? { transform: `translateX(${leaving === "right" ? 130 : -130}%) rotate(${leaving === "right" ? 18 : -18}deg)`, opacity: 0, transition: "transform 200ms ease-in, opacity 200ms ease-in" }
    : { transform: `translateX(${dx}px) rotate(${dx / 22}deg)`, transition: dragging ? "none" : "transform 180ms ease-out" };
  const leftWord = received ? "Decline" : "Not for me";
  const rightWord = received ? "Accept" : "Interested";
  const round = "flex items-center justify-center rounded-full shadow-sm transition-colors disabled:opacity-50 aria-disabled:opacity-50";
  const plain = `${round} border border-stone-300 bg-surface text-stone-700 hover:bg-stone-100`;
  const column = "flex w-20 flex-col items-center gap-1 text-xs font-medium text-stone-700";

  return (
    // Clipped sideways so a card flying off never widens the page, which makes phones jump to the top.
    <div className="-mx-4 overflow-x-clip px-4">
      <div
        className="mx-auto flex h-[var(--deck-h)] min-h-[340px] w-full max-w-md flex-col sm:h-auto"
        onKeyDown={(e) => {
          if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
          e.preventDefault();
          commit(e.key === "ArrowRight" ? "right" : "left", true);
        }}
      >
        <p className="sr-only" aria-live="polite">Now showing {top.fullName}, {top.age}.</p>
        <div className="relative min-h-0 w-full flex-1 sm:aspect-[4/5] sm:max-h-[58vh] sm:flex-none">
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
              ref={card}
              type="button"
              className="relative block h-full w-full focus-visible:outline focus-visible:outline-4 focus-visible:-outline-offset-4 focus-visible:outline-marigold"
              onClick={() => { if (swiped.current) { swiped.current = false; return; } onOpen(top.id); }}
              draggable={false}
            >
              <Face c={top} priority />
              <span className="sr-only">. Open full profile</span>
              <span aria-hidden="true" style={{ opacity: Math.max(0, pull) }} className="absolute left-4 top-14 -rotate-12 rounded-lg border-2 border-emerald-300 bg-black/30 px-3 py-1 text-lg font-bold uppercase tracking-wide text-emerald-200">{rightWord}</span>
              <span aria-hidden="true" style={{ opacity: Math.max(0, -pull) }} className="absolute right-4 top-14 rotate-12 rounded-lg border-2 border-white/80 bg-black/30 px-3 py-1 text-lg font-bold uppercase tracking-wide text-white">{leftWord}</span>
            </button>
          </article>
          {hint && (
            <p className="pointer-events-none absolute inset-x-4 top-1/3 rounded-xl bg-black/75 px-4 py-3 text-center text-sm font-medium text-white">
              Swipe right if you&rsquo;re interested, left to pass. Tap the photo for the full profile.
            </p>
          )}
        </div>

        <div className="mt-3 flex shrink-0 items-start justify-center gap-4">
          <span className={column}>
            <button type="button" onClick={() => commit("left", true)} aria-disabled={busy} aria-label={received ? `Decline interest from ${top.fullName}` : `Not for me: ${top.fullName}`} className={`${plain} h-14 w-14`}>
              <X className="h-6 w-6" aria-hidden="true" />
            </button>
            <span aria-hidden="true">{leftWord}</span>
          </span>
          <span className={column}>
            <button type="button" onClick={() => !busy && act.onSave(top)} aria-disabled={busy} aria-pressed={top.shortlisted} aria-label={top.shortlisted ? `Remove ${top.fullName} from saved` : `Save ${top.fullName}`} className={`${plain} my-1 h-12 w-12`}>
              <Bookmark className={`h-5 w-5 ${top.shortlisted ? "fill-current text-brand-600" : ""}`} aria-hidden="true" />
            </button>
            <span aria-hidden="true">{top.shortlisted ? "Saved" : "Save"}</span>
          </span>
          <span className={column}>
            <button type="button" onClick={() => commit("right", true)} disabled={noRight} aria-disabled={busy} title={act.blocked} aria-label={received ? `Accept interest from ${top.fullName}` : `Interested: send interest to ${top.fullName}`} className={`${round} h-14 w-14 bg-primary text-white hover:bg-primary-hover`}>
              <Heart className="h-6 w-6" aria-hidden="true" />
            </button>
            <span aria-hidden="true">{rightWord}</span>
          </span>
        </div>
        <p className="mt-3 hidden text-center text-sm text-stone-600 lg:block">The arrow keys work too.</p>
      </div>
    </div>
  );
}
