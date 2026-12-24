"use client";

import Image from "next/image";
import { useState } from "react";
import { ChevronLeft, ChevronRight, Images, Lock } from "lucide-react";
import { initialsOf } from "@/lib/constants";
import { Sheet } from "./ui";

export interface PhotoReference {
  id: string;
  sortOrder?: number;
  isPrimary?: boolean;
}

function inOrder(photos?: PhotoReference[] | null) {
  return [...(photos ?? [])].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
}

/** One private photo with an initials fallback while missing or unavailable. Fills its parent. */
export function Photo({
  photo,
  name,
  tone,
  locked = false,
  alt,
  contain = false,
  size = "thumb",
  priority = false,
}: {
  photo?: PhotoReference;
  name: string;
  tone?: string;
  locked?: boolean;
  alt?: string;
  contain?: boolean;
  /** The small copy is enough everywhere but the profile sheet, the viewer and the biodata. */
  size?: "thumb" | "full";
  /** Loads at once: the top swipe card and the first list row. */
  priority?: boolean;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<string | null>(null);
  const initials = (missing: boolean) => (
    <span
      role={missing && alt !== "" ? "img" : undefined}
      aria-label={missing && alt !== "" ? `${name}, no photo` : undefined}
      aria-hidden={missing && alt !== "" ? undefined : true}
      className="absolute inset-0 flex items-center justify-center [container-type:size]"
      style={{ background: `linear-gradient(160deg, ${tone || "#7e1f57"}, #2a0a21 130%)` }}
    >
      <span className="font-serif text-[min(38cqw,38cqh)] leading-none text-white/90">{initialsOf(name)}</span>
    </span>
  );
  if (!photo || failed === photo.id) return initials(true);
  const src = photoUrl(photo.id, locked, size);
  return (
    <>
      {loaded !== src && initials(false)}
      <Image
        // The blurred and clear versions share an id, so they need separate cache entries.
        src={src}
        alt={alt ?? `${name}'s photo`}
        fill
        sizes="(max-width: 640px) 100vw, 33vw"
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        onLoad={() => setLoaded(src)}
        onError={() => setFailed(photo.id)}
        draggable={false}
        className={contain ? "object-contain" : "object-cover"}
      />
    </>
  );
}

export function photoUrl(id: string, locked: boolean, size: "thumb" | "full") {
  return `/api/photos/${id}/image?v=${locked ? "blurred" : "clear"}${size === "thumb" ? "&size=thumb" : ""}`;
}

/** Inline swipeable photos. */
export function PhotoCarousel({
  photos,
  name,
  tone,
  locked,
  className = "",
  contain,
}: {
  photos?: PhotoReference[] | null;
  name: string;
  tone?: string;
  locked?: boolean;
  className?: string;
  contain?: boolean;
}) {
  const ordered = inOrder(photos);
  const [index, setIndex] = useState(0);
  const [startX, setStartX] = useState<number | null>(null);
  const many = ordered.length > 1;
  const step = (by: number) => setIndex((i) => (i + by + ordered.length) % ordered.length);
  return (
    <div
      className={`relative overflow-hidden bg-stone-100 ${className}`}
      role="group"
      aria-label={`${name}'s photos`}
      onTouchStart={(e) => setStartX(e.touches[0]?.clientX ?? null)}
      onTouchEnd={(e) => {
        const moved = (e.changedTouches[0]?.clientX ?? 0) - (startX ?? 0);
        if (many && startX !== null && Math.abs(moved) > 40) step(moved < 0 ? 1 : -1);
        setStartX(null);
      }}
      onKeyDown={(e) => {
        if (many && e.key === "ArrowLeft") step(-1);
        if (many && e.key === "ArrowRight") step(1);
      }}
    >
      <Photo photo={ordered[index]} name={name} tone={tone} locked={locked} contain={contain} size="full" priority alt={`${name}, photo ${index + 1} of ${ordered.length}`} />
      {locked && ordered.length > 0 && (
        <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-black/65 px-3 py-1 text-xs font-medium text-white">
          <Lock className="h-3 w-3" aria-hidden="true" /> Photo blurred until a match
        </span>
      )}
      {many && (
        <>
          <button type="button" onClick={() => step(-1)} aria-label="Previous photo" className="absolute left-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70">
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button type="button" onClick={() => step(1)} aria-label="Next photo" className="absolute right-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70">
            <ChevronRight className="h-5 w-5" />
          </button>
          <span className="absolute bottom-3 right-3 rounded-full bg-black/60 px-2.5 py-0.5 text-xs font-medium text-white">
            {index + 1} / {ordered.length}
          </span>
        </>
      )}
    </div>
  );
}

/** Cover thumbnail that opens every photo in a viewer. */
export function PhotoGallery({
  photos,
  name,
  tone,
  locked = false,
  className = "aspect-[4/3]",
}: {
  photos?: PhotoReference[] | null;
  name: string;
  tone?: string;
  locked?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const ordered = inOrder(photos);
  return (
    <>
      <button
        type="button"
        disabled={ordered.length === 0}
        onClick={() => setOpen(true)}
        aria-label={ordered.length ? `View ${name}'s photos` : `${name} has no photos`}
        className={`relative block overflow-hidden bg-stone-100 ${className}`}
      >
        <Photo photo={ordered[0]} name={name} tone={tone} locked={locked} />
        {ordered.length > 1 && (
          <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 rounded-full bg-black/65 px-2 py-0.5 text-xs font-medium text-white">
            <Images className="h-3 w-3" aria-hidden="true" /> {ordered.length}
          </span>
        )}
      </button>
      {open && (
        <Sheet title={name} size="lg" onClose={() => setOpen(false)}>
          <PhotoCarousel photos={ordered} name={name} tone={tone} locked={locked} contain className="h-[72dvh] bg-stone-900" />
        </Sheet>
      )}
    </>
  );
}
