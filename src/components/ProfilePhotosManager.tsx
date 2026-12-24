"use client";

import { useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { ArrowRight, ArrowLeft, ImagePlus, Loader2, Star, Trash2 } from "lucide-react";
import { messageOf, request } from "@/lib/client";
import { PhotoGallery, PhotoReference } from "./PhotoGallery";
import { ChoiceGroup, revealAbove } from "./ui";

interface ProfilePhoto extends PhotoReference {
  createdAt: string;
}

const ASKED = "sutra:askPhotos";
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_FILE_SIZE = 4 * 1024 * 1024;
const MAX_SOURCE_SIZE = 40 * 1024 * 1024;

/** Phone photos often exceed the upload limit, so shrink them on the device first. */
async function shrink(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size <= 1.5 * 1024 * 1024) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
    return blob ? new File([blob], "photo.jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file; // The server validates and explains anything it can't accept.
  }
}

export function ProfilePhotosManager({
  name,
  tone,
  candidateId,
  step,
  onBusy,
  onState,
  onBlur,
  questionError,
  onPhotos,
  ref,
}: {
  /** The list as it now stands, once loaded. */
  onPhotos?: (photos: PhotoReference[]) => void;
  /** Opens the photo picker from elsewhere on the page. */
  ref?: React.Ref<{ pick: () => void }>;
  name: string;
  tone?: string;
  candidateId?: string;
  /** First run's photo step: large tiles, and the question stays with the stored answer selected. */
  step?: { blurPhotos: boolean };
  /** True while a photo is uploading. */
  onBusy?: (busy: boolean) => void;
  /** `unanswered`: a first photo was added and nobody has said who can see it. */
  onState?: (state: { count: number; unanswered: boolean }) => void;
  /** The stored blur setting changed. */
  onBlur?: (blurPhotos: boolean) => void;
  questionError?: string;
}) {
  // The id of a first photo that is still waiting for the answer, kept across a refresh.
  const [asked, setAsked] = useState("");
  const [answer, setAnswer] = useState<"" | "all" | "blur">("");
  const question = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!candidateId) setAsked(window.sessionStorage.getItem(ASKED) ?? "");
  }, [candidateId]);
  const [photos, setPhotos] = useState<ProfilePhoto[]>([]);
  const [maxPhotos, setMaxPhotos] = useState(6);
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [pendingPhotoAction, setPendingPhotoAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const section = useRef<HTMLElement>(null);
  useImperativeHandle(ref, () => ({
    pick() {
      section.current?.scrollIntoView({ block: "start" });
      inputRef.current?.click();
    },
  }));
  const loaded = useRef(false);
  const report = useRef(onPhotos);
  report.current = onPhotos;
  useEffect(() => {
    if (loaded.current) report.current?.(photos);
  }, [photos]);

  const loadPhotos = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const query = candidateId ? `?candidateId=${encodeURIComponent(candidateId)}` : "";
      const response = await fetch(`/api/profile/photos${query}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load the photos.");
      loaded.current = true;
      setPhotos(data.photos ?? []);
      setMaxPhotos(data.maxPhotos ?? 6);
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : "Could not load the photos."
      );
    } finally {
      setIsLoading(false);
    }
  }, [candidateId]);

  useEffect(() => {
    void loadPhotos();
  }, [loadPhotos]);

  async function uploadSelected(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    setError(null);
    setNotice(null);
    if (files.length === 0) return;
    if (files.length + photos.length > maxPhotos) {
      setError(`You can add ${Math.max(0, maxPhotos - photos.length)} more photos.`);
      return;
    }

    for (const file of files) {
      if (!ALLOWED_TYPES.has(file.type)) {
        setError("Use JPEG, PNG, or WebP images.");
        return;
      }
      if (file.size === 0 || file.size > MAX_SOURCE_SIZE) {
        setError("That photo is too large. Choose one under 40 MB.");
        return;
      }
    }

    setIsUploading(true);
    try {
      for (let index = 0; index < files.length; index += 1) {
        const formData = new FormData();
        const file = await shrink(files[index]);
        if (file.size > MAX_FILE_SIZE) throw new Error("That photo is too large. Choose a smaller one.");
        formData.append("file", file);
        if (candidateId) formData.append("candidateId", candidateId);
        const response = await fetch("/api/profile/photos", {
          method: "POST",
          body: formData,
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Photo upload failed.");
        setPhotos((current) => [...current, data.photo]);
        if (data.askVisibility && !candidateId) {
          window.sessionStorage.setItem(ASKED, data.photo.id);
          setAsked(data.photo.id);
          setAnswer("");
          onBlur?.(true);
        }
      }
      setNotice(`${files.length === 1 ? "Photo" : "Photos"} added to ${candidateId ? "the" : "your"} profile.`);
    } catch (uploadError) {
      await loadPhotos();
      setError(
        uploadError instanceof Error ? uploadError.message : "Photo upload failed."
      );
    } finally {
      setIsUploading(false);
    }
  }

  async function saveOrder(photoIds: string[], actionKey: string) {
    if (pendingPhotoAction || isUploading) return;
    setPendingPhotoAction(actionKey);
    setError(null);
    try {
      const response = await fetch(`/api/profile/photos/${photoIds[0]}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ photoIds }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Could not update your photo order.");
      }
      setPhotos((current) => {
        const byId = new Map(current.map((photo) => [photo.id, photo]));
        return photoIds.flatMap((id, sortOrder) => {
          const photo = byId.get(id);
          return photo ? [{ ...photo, sortOrder, isPrimary: sortOrder === 0 }] : [];
        });
      });
      setNotice("Photo order updated.");
    } catch (orderError) {
      await loadPhotos();
      setError(
        orderError instanceof Error
          ? orderError.message
          : "Connection issue. Could not update the photo order."
      );
    } finally {
      setPendingPhotoAction(null);
    }
  }

  async function movePhoto(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (
      targetIndex < 0 ||
      targetIndex >= photos.length ||
      pendingPhotoAction ||
      isUploading
    ) return;
    const ordered = [...photos];
    [ordered[index], ordered[targetIndex]] = [ordered[targetIndex], ordered[index]];
    await saveOrder(
      ordered.map((photo) => photo.id),
      `order:${photos[index].id}:${direction}`
    );
  }

  async function deletePhoto(photo: ProfilePhoto) {
    if (pendingPhotoAction || isUploading) return;
    if (!window.confirm(`Delete this photo from ${candidateId ? "this" : "your"} profile?`)) return;
    setPendingPhotoAction(`delete:${photo.id}`);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/profile/photos/${photo.id}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not delete the photo.");
      setPhotos((current) => current.filter((item) => item.id !== photo.id));
      setNotice("Photo deleted.");
    } catch (deleteError) {
      setError(
        deleteError instanceof Error ? deleteError.message : "Could not delete the photo."
      );
    } finally {
      setPendingPhotoAction(null);
    }
  }

  const waiting = !candidateId && photos.some((photo) => photo.id === asked);
  const showQuestion = !candidateId && !isLoading && photos.length > 0 && (step ? true : waiting || answer !== "");
  const chosen = answer || (step && !waiting ? (step.blurPhotos ? "blur" : "all") : "");
  const unanswered = waiting && answer === "";
  useEffect(() => {
    onBusy?.(isUploading);
  }, [isUploading, onBusy]);
  useEffect(() => {
    if (!isLoading) onState?.({ count: photos.length, unanswered });
  }, [isLoading, photos.length, unanswered, onState]);
  useEffect(() => {
    if (waiting) revealAbove(question.current);
  }, [waiting]);

  async function choose(next: string) {
    const before = answer;
    setAnswer(next as "all" | "blur");
    setError(null);
    try {
      await request("/api/profile", { method: "PATCH", json: { blurPhotos: next === "blur" } });
      window.sessionStorage.removeItem(ASKED);
      setAsked("");
      onBlur?.(next === "blur");
    } catch (saveError) {
      setAnswer(before);
      setError(messageOf(saveError));
    }
  }

  const locked = isLoading || isUploading || pendingPhotoAction !== null;
  const pickFile = () => inputRef.current?.click();
  const input = (
    <input
      ref={inputRef}
      type="file"
      accept="image/jpeg,image/png,image/webp"
      multiple
      className="sr-only"
      onChange={uploadSelected}
      aria-label="Choose profile photos"
      tabIndex={-1}
    />
  );
  const tile = (label: string, wide: boolean) => (
    <button type="button" onClick={pickFile} disabled={locked} aria-busy={isUploading} className={`flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-stone-400 bg-surface p-4 font-semibold text-stone-800 hover:bg-stone-100 ${wide ? "col-span-2 aspect-[4/3]" : "min-h-[10rem]"}`}>
      {isUploading ? <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" /> : <ImagePlus className="h-8 w-8 text-brand-600" aria-hidden="true" />}
      {isUploading ? "Uploading" : label}
    </button>
  );

  return (
    <section ref={section} className={step ? "space-y-4" : "card scroll-mt-20 space-y-4 p-5"} aria-labelledby={step ? undefined : "profile-photos-heading"} aria-label={step ? "Photos" : undefined}>
      {step && input}
      {!step && (
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="profile-photos-heading" className="text-lg font-semibold text-stone-900">
            Profile photos
          </h2>
          <p className="mt-1 max-w-xl text-sm text-stone-600">
            Add up to {maxPhotos}. The first is the cover. Location data is removed from every photo.
          </p>
        </div>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={isLoading || isUploading || pendingPhotoAction !== null || photos.length >= maxPhotos}
          aria-busy={isUploading}
          className="btn-primary shrink-0 py-2 text-xs"
        >
          {isUploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
          {isUploading ? "Uploading..." : "Add photos"}
        </button>
        {input}
      </div>
      )}

      {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {notice && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}

      {isLoading ? (
        <p role="status" className="flex items-center justify-center gap-2 py-6 text-sm text-stone-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading {candidateId ? "the" : "your"} photos...
        </p>
      ) : photos.length === 0 ? (
        step ? <div className="grid grid-cols-2">{tile("Add a photo", true)}</div> :
        <div className="rounded-2xl border border-dashed border-stone-300 bg-stone-50 p-8 text-center">
          <ImagePlus className="mx-auto h-8 w-8 text-stone-400" />
          <p className="mt-2 text-sm font-semibold text-stone-700">Profiles with a clear, recent photo get more replies</p>
          <p className="mt-1 text-xs text-stone-500">JPEG, PNG or WebP.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          {photos.map((photo, index) => (
            <div key={photo.id} className="overflow-hidden rounded-2xl border border-stone-200 bg-surface">
              <PhotoGallery
                photos={[photo]}
                name={name}
                tone={tone}
                className="aspect-[4/5] w-full"
              />
              <div className="flex flex-wrap items-center justify-between gap-1 p-2">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-stone-600">
                  {photo.isPrimary ? <><Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" /> Cover photo</> : `Photo ${index + 1}`}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => movePhoto(index, -1)}
                    disabled={index === 0 || isUploading || pendingPhotoAction !== null}
                    aria-busy={pendingPhotoAction === `order:${photo.id}:-1`}
                    className="rounded-lg p-2 text-stone-500 hover:bg-stone-100 disabled:opacity-30"
                    aria-label={`Move photo ${index + 1} earlier`}
                  >
                    {pendingPhotoAction === `order:${photo.id}:-1` ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ArrowLeft className="h-4 w-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => movePhoto(index, 1)}
                    disabled={index === photos.length - 1 || isUploading || pendingPhotoAction !== null}
                    aria-busy={pendingPhotoAction === `order:${photo.id}:1`}
                    className="rounded-lg p-2 text-stone-500 hover:bg-stone-100 disabled:opacity-30"
                    aria-label={`Move photo ${index + 1} later`}
                  >
                    {pendingPhotoAction === `order:${photo.id}:1` ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ArrowRight className="h-4 w-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => deletePhoto(photo)}
                    disabled={isUploading || pendingPhotoAction !== null}
                    aria-busy={pendingPhotoAction === `delete:${photo.id}`}
                    className="rounded-lg p-2 text-rose-600 hover:bg-rose-50 disabled:opacity-30"
                    aria-label={`Delete photo ${index + 1}`}
                  >
                    {pendingPhotoAction === `delete:${photo.id}` ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          ))}
          {step && photos.length < maxPhotos && tile("Add another", false)}
        </div>
      )}
      {showQuestion && (
        <div ref={question}>
          <ChoiceGroup label="Who can see the photos?" options={[{ value: "all", label: "All members" }, { value: "blur", label: "Blurred until a match" }]} value={chosen} error={unanswered ? questionError : undefined} selectOnMove={false} onChange={(next) => void choose(next)} />
        </div>
      )}
      {isUploading && (
        <p role="status" className="flex items-center gap-2 text-xs text-stone-500">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Uploading {candidateId ? "the" : "your"} photos securely...
        </p>
      )}
      {pendingPhotoAction?.startsWith("order:") && (
        <p role="status" className="flex items-center gap-2 text-xs text-stone-500">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Updating photo order...
        </p>
      )}
    </section>
  );
}
