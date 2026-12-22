"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ImagePlus, Star, Trash2 } from "lucide-react";
import { PhotoGallery, PhotoReference } from "./PhotoGallery";

interface ProfilePhoto extends PhotoReference {
  createdAt: string;
}

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_FILE_SIZE = 4 * 1024 * 1024;

export function ProfilePhotosManager({ name, tone }: { name: string; tone?: string }) {
  const [photos, setPhotos] = useState<ProfilePhoto[]>([]);
  const [maxPhotos, setMaxPhotos] = useState(6);
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const loadPhotos = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/profile/photos");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load your photos.");
      setPhotos(data.photos ?? []);
      setMaxPhotos(data.maxPhotos ?? 6);
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : "Could not load your photos."
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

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
      if (file.size === 0 || file.size > MAX_FILE_SIZE) {
        setError("Each photo must be smaller than 4 MB.");
        return;
      }
    }

    setIsUploading(true);
    try {
      for (let index = 0; index < files.length; index += 1) {
        const formData = new FormData();
        formData.append("file", files[index]);
        const response = await fetch("/api/profile/photos", {
          method: "POST",
          body: formData,
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Photo upload failed.");
      }
      await loadPhotos();
      setNotice(`${files.length === 1 ? "Photo" : "Photos"} added to your profile.`);
    } catch (uploadError) {
      await loadPhotos();
      setError(
        uploadError instanceof Error ? uploadError.message : "Photo upload failed."
      );
    } finally {
      setIsUploading(false);
    }
  }

  async function saveOrder(photoIds: string[]) {
    setError(null);
    try {
      const response = await fetch(`/api/profile/photos/${photoIds[0]}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ photoIds }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Could not update your photo order.");
        await loadPhotos();
        return;
      }
      setPhotos((current) => {
        const byId = new Map(current.map((photo) => [photo.id, photo]));
        return photoIds.flatMap((id, sortOrder) => {
          const photo = byId.get(id);
          return photo ? [{ ...photo, sortOrder, isPrimary: sortOrder === 0 }] : [];
        });
      });
      setNotice("Photo order updated.");
    } catch {
      setError("Connection issue. Could not update your photo order.");
      await loadPhotos();
    }
  }

  async function movePhoto(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= photos.length) return;
    const ordered = [...photos];
    [ordered[index], ordered[targetIndex]] = [ordered[targetIndex], ordered[index]];
    await saveOrder(ordered.map((photo) => photo.id));
  }

  async function deletePhoto(photo: ProfilePhoto) {
    if (!window.confirm("Delete this photo from your profile?")) return;
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/profile/photos/${photo.id}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not delete the photo.");
      setPhotos((current) => current.filter((item) => item.id !== photo.id));
      setNotice("Photo deleted.");
      await loadPhotos();
    } catch (deleteError) {
      setError(
        deleteError instanceof Error ? deleteError.message : "Could not delete the photo."
      );
    }
  }

  return (
    <section className="card space-y-4 p-6" aria-labelledby="profile-photos-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="profile-photos-heading" className="font-serif text-xl font-bold text-stone-900">
            Profile photos
          </h2>
          <p className="mt-1 max-w-xl text-xs leading-relaxed text-stone-500">
            Add up to {maxPhotos} photos. Your first photo is the cover shown to matches.
            When photo blur is on, others see a privacy-blurred preview until an interest is accepted.
          </p>
        </div>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={isLoading || isUploading || photos.length >= maxPhotos}
          className="btn-primary shrink-0 py-2 text-xs"
        >
          <ImagePlus className="h-4 w-4" />
          {isUploading ? "Uploading..." : "Add photos"}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="sr-only"
          onChange={uploadSelected}
          aria-label="Choose profile photos"
        />
      </div>

      {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {notice && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}

      {isLoading ? (
        <p className="py-6 text-center text-sm text-stone-500">Loading your photos...</p>
      ) : photos.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-stone-50 p-8 text-center">
          <ImagePlus className="mx-auto h-8 w-8 text-stone-400" />
          <p className="mt-2 text-sm font-semibold text-stone-700">A photo helps make a real connection</p>
          <p className="mt-1 text-xs text-stone-500">Add a clear, recent photo you are comfortable sharing.</p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {photos.map((photo, index) => (
            <div key={photo.id} className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
              <PhotoGallery
                photos={[photo]}
                name={name}
                tone={tone}
                className="aspect-[4/3]"
              />
              <div className="flex items-center justify-between gap-2 p-2.5">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-stone-600">
                  {photo.isPrimary ? <><Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" /> Cover photo</> : `Photo ${index + 1}`}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => movePhoto(index, -1)}
                    disabled={index === 0 || isUploading}
                    className="rounded-lg p-2 text-stone-500 hover:bg-stone-100 disabled:opacity-30"
                    aria-label={`Move photo ${index + 1} earlier`}
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => movePhoto(index, 1)}
                    disabled={index === photos.length - 1 || isUploading}
                    className="rounded-lg p-2 text-stone-500 hover:bg-stone-100 disabled:opacity-30"
                    aria-label={`Move photo ${index + 1} later`}
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deletePhoto(photo)}
                    disabled={isUploading}
                    className="rounded-lg p-2 text-rose-600 hover:bg-rose-50 disabled:opacity-30"
                    aria-label={`Delete photo ${index + 1}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      {isUploading && <p role="status" className="text-xs text-stone-500">Uploading your photos securely...</p>}
    </section>
  );
}
