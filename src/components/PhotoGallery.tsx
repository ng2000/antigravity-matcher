"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Images, Lock, X } from "lucide-react";
import { initialsOf } from "@/lib/constants";

export interface PhotoReference {
  id: string;
  sortOrder?: number;
  isPrimary?: boolean;
}

export function PhotoGallery({
  photos = [],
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
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);
  const orderedPhotos = [...(photos ?? [])].sort(
    (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
  );
  const activePhoto = orderedPhotos[activeIndex];

  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setIsOpen(false);
      if (event.key === "ArrowLeft") {
        setActiveIndex((index) => (index - 1 + orderedPhotos.length) % orderedPhotos.length);
      }
      if (event.key === "ArrowRight") {
        setActiveIndex((index) => (index + 1) % orderedPhotos.length);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, orderedPhotos.length]);

  function showPrevious() {
    setActiveIndex((index) => (index - 1 + orderedPhotos.length) % orderedPhotos.length);
  }

  function showNext() {
    setActiveIndex((index) => (index + 1) % orderedPhotos.length);
  }

  return (
    <>
      <div className={`relative overflow-hidden bg-stone-100 ${className}`}>
        <button
          type="button"
          disabled={orderedPhotos.length === 0}
          onClick={() => {
            setActiveIndex(0);
            setIsOpen(true);
          }}
          className="group absolute inset-0 flex h-full w-full items-center justify-center text-left disabled:cursor-default"
          aria-label={
            orderedPhotos.length > 0
              ? `View ${orderedPhotos.length} ${orderedPhotos.length === 1 ? "photo" : "photos"} for ${name}`
              : `No photos added for ${name}`
          }
        >
          {activePhoto ? (
            <Image
              key={`${activePhoto.id}-${locked}`}
              src={`/api/photos/${activePhoto.id}/image`}
              alt={`${name}'s profile`}
              fill
              sizes="(max-width: 768px) 100vw, 33vw"
              unoptimized
              className="object-cover transition duration-300 group-hover:scale-[1.02]"
            />
          ) : (
            <div
              className="flex h-full w-full items-center justify-center"
              style={{
                background: `linear-gradient(135deg, ${tone || "#be123c"} 0%, #1f2937 140%)`,
              }}
            >
              <span className="font-serif text-4xl font-bold tracking-wide text-white/90 drop-shadow">
                {initialsOf(name)}
              </span>
            </div>
          )}
        </button>
        {orderedPhotos.length > 1 && (
          <span className="pointer-events-none absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-1 text-xs font-semibold text-white">
            <Images className="h-3.5 w-3.5" />
            {orderedPhotos.length}
          </span>
        )}
        {locked && orderedPhotos.length > 0 && (
          <span className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-semibold text-white">
            <Lock className="h-3 w-3" />
            Photo protected
          </span>
        )}
      </div>

      {isOpen && activePhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${name}'s photos`}
          className="fixed inset-0 z-[70] flex flex-col items-center justify-center bg-stone-950/95 p-4 text-white backdrop-blur-sm"
          onClick={() => setIsOpen(false)}
        >
          <button
            type="button"
            className="absolute right-4 top-4 rounded-full bg-white/10 p-2 hover:bg-white/20"
            onClick={() => setIsOpen(false)}
            aria-label="Close photo gallery"
          >
            <X className="h-5 w-5" />
          </button>
          <div
            className="relative h-[min(78vh,760px)] w-full max-w-4xl"
            onClick={(event) => event.stopPropagation()}
            onTouchStart={(event) => {
              touchStartX.current = event.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(event) => {
              const startX = touchStartX.current;
              const endX = event.changedTouches[0]?.clientX;
              touchStartX.current = null;
              if (startX === null || endX === undefined || orderedPhotos.length < 2) return;
              if (startX - endX > 50) showNext();
              if (endX - startX > 50) showPrevious();
            }}
          >
            <Image
              key={`${activePhoto.id}-${locked}`}
              src={`/api/photos/${activePhoto.id}/image`}
              alt={`${name}, photo ${activeIndex + 1} of ${orderedPhotos.length}`}
              fill
              sizes="100vw"
              unoptimized
              priority
              className="object-contain"
            />
            {orderedPhotos.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={showPrevious}
                  aria-label="Previous photo"
                  className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-black/50 p-2 hover:bg-black/75"
                >
                  <ChevronLeft className="h-6 w-6" />
                </button>
                <button
                  type="button"
                  onClick={showNext}
                  aria-label="Next photo"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-black/50 p-2 hover:bg-black/75"
                >
                  <ChevronRight className="h-6 w-6" />
                </button>
              </>
            )}
          </div>
          <p className="mt-4 text-sm text-white/80">
            {name} {orderedPhotos.length > 1 && `• ${activeIndex + 1} of ${orderedPhotos.length}`}
          </p>
        </div>
      )}
    </>
  );
}
