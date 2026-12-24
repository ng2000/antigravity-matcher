"use client";

import { useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Eye, ImagePlus, Loader2, Plus, Star, Trash2 } from "lucide-react";
import { messageOf, request } from "@/lib/client";
import { Photo, PhotoCarousel, type PhotoReference } from "./PhotoGallery";
import { Button, ChoiceGroup, ErrorState, FormError, revealAbove, Sheet, useToast } from "./ui";

interface ProfilePhoto extends PhotoReference {
  createdAt: string;
}

/** A chosen photo that is not on the server yet. */
interface Pending {
  key: string;
  file: File;
  url: string;
  state: "uploading" | "failed";
  message?: string;
  /** A file that can never be accepted has no "Try again". */
  retry: boolean;
}

/** What the sheet over one photo shows. */
type Opened = { id: string; view: "menu" | "view" | "delete" };

const ROW = "flex min-h-[44px] w-full items-center gap-3 px-5 text-left text-[15px] font-medium hover:bg-stone-100";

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
  onSaving,
  onState,
  onBlur,
  onReview,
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
  /** True while the answer to "Who can see the photos?" is being saved. */
  onSaving?: (saving: boolean) => void;
  /** `unanswered`: a first photo was added and nobody has said who can see it. */
  onState?: (state: { count: number; unanswered: boolean }) => void;
  /** The stored blur setting changed. */
  onBlur?: (blurPhotos: boolean) => void;
  /** A new photo sent a reviewed profile back for review. */
  onReview?: () => void;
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
  const [pending, setPending] = useState<Pending[]>([]);
  /** "2 of 4" while a batch is going up. */
  const [progress, setProgress] = useState<{ at: number; of: number } | null>(null);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const toast = useToast();
  const staff = Boolean(candidateId);
  const isUploading = progress !== null;
  const urls = useRef(new Set<string>());
  useEffect(() => {
    const made = urls.current;
    return () => made.forEach((url) => URL.revokeObjectURL(url));
  }, []);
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
    setLoadError("");
    try {
      const query = candidateId ? `?candidateId=${encodeURIComponent(candidateId)}` : "";
      const data = await request<{ photos?: ProfilePhoto[]; maxPhotos?: number }>(`/api/profile/photos${query}`);
      loaded.current = true;
      setPhotos(data.photos ?? []);
      setMaxPhotos(data.maxPhotos ?? 6);
    } catch (err) {
      setLoadError(messageOf(err));
    } finally {
      setIsLoading(false);
    }
  }, [candidateId]);

  useEffect(() => {
    void loadPhotos();
  }, [loadPhotos]);

  const drop = (item: Pending) => {
    URL.revokeObjectURL(item.url);
    urls.current.delete(item.url);
    setPending((list) => list.filter((p) => p.key !== item.key));
  };
  const mark = (key: string, change: Partial<Pending>) => setPending((list) => list.map((p) => (p.key === key ? { ...p, ...change } : p)));

  /** One at a time, so the order is kept. A failure does not stop the files after it. */
  async function upload(items: Pending[]) {
    let added = 0;
    let notice = "";
    for (const [index, item] of items.entries()) {
      setProgress({ at: index + 1, of: items.length });
      mark(item.key, { state: "uploading", message: undefined });
      try {
        const file = await shrink(item.file);
        if (file.size > MAX_FILE_SIZE) throw new Error("That photo is too large. Choose a smaller one.");
        const body = new FormData();
        body.append("file", file);
        if (candidateId) body.append("candidateId", candidateId);
        const data = await request<{ photo: ProfilePhoto; askVisibility?: boolean; notice?: string }>("/api/profile/photos", { method: "POST", body });
        setPhotos((current) => [...current, data.photo]);
        drop(item);
        added += 1;
        if (data.notice) {
          notice = data.notice;
          onReview?.();
        }
        if (data.askVisibility && !candidateId) {
          window.sessionStorage.setItem(ASKED, data.photo.id);
          setAsked(data.photo.id);
          setAnswer("");
          onBlur?.(true);
        }
      } catch (err) {
        mark(item.key, { state: "failed", message: messageOf(err) });
      }
    }
    setProgress(null);
    if (added) toast(notice || (staff ? (added === 1 ? "Photo added." : "Photos added.") : `${added === 1 ? "Photo" : "Photos"} added to your profile.`));
  }

  function uploadSelected(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    setError("");
    if (files.length === 0 || isUploading) return;
    const free = Math.max(0, maxPhotos - photos.length - pending.length);
    if (files.length > free) {
      setError(free === 0 ? `There is room for ${maxPhotos} photos. Delete or remove one first.` : `You can add ${free} more ${free === 1 ? "photo" : "photos"}.`);
      return;
    }
    const items = files.map((file): Pending => {
      const url = URL.createObjectURL(file);
      urls.current.add(url);
      const message = !ALLOWED_TYPES.has(file.type)
        ? "Use JPEG, PNG, or WebP images."
        : file.size === 0 || file.size > MAX_SOURCE_SIZE
          ? "That photo is too large. Choose one under 40 MB."
          : undefined;
      return { key: url, file, url, message, state: message ? "failed" : "uploading", retry: !message };
    });
    setPending((list) => [...list, ...items]);
    const good = items.filter((item) => item.retry);
    if (good.length) void upload(good);
  }

  /** Puts the photos in this order, on the screen and on the server. */
  async function saveOrder(ids: string[]) {
    await request(`/api/profile/photos/${ids[0]}`, { method: "PATCH", json: { photoIds: ids } });
    setPhotos((current) => {
      const byId = new Map(current.map((photo) => [photo.id, photo]));
      return ids.flatMap((id, sortOrder) => {
        const photo = byId.get(id);
        return photo ? [{ ...photo, sortOrder, isPrimary: sortOrder === 0 }] : [];
      });
    });
  }

  async function change(work: () => Promise<void>) {
    if (working || isUploading) return;
    setWorking(true);
    setError("");
    try {
      await work();
      setOpened(null);
    } catch (err) {
      setOpened(null);
      setError(messageOf(err));
      await loadPhotos();
    } finally {
      setWorking(false);
    }
  }

  const makeCover = (id: string) =>
    change(async () => {
      const before = photos.map((photo) => photo.id);
      await saveOrder([id, ...before.filter((other) => other !== id)]);
      toast("Cover photo changed.", { label: "Undo", run: () => void saveOrder(before).catch((err) => toast.error(messageOf(err))) });
    });

  const deletePhoto = (id: string) =>
    change(async () => {
      await request(`/api/profile/photos/${id}`, { method: "DELETE" });
      // The server makes the next one the cover.
      setPhotos((current) => current.filter((item) => item.id !== id).map((item, sortOrder) => ({ ...item, sortOrder, isPrimary: sortOrder === 0 })));
      toast("Photo deleted.");
    });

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
    setError("");
    onSaving?.(true);
    try {
      await request("/api/profile", { method: "PATCH", json: { blurPhotos: next === "blur" } });
      window.sessionStorage.removeItem(ASKED);
      setAsked("");
      onBlur?.(next === "blur");
    } catch (saveError) {
      setAnswer(before);
      setError(messageOf(saveError));
    } finally {
      onSaving?.(false);
    }
  }

  const locked = isLoading || isUploading || working;
  const full = photos.length + pending.length >= maxPhotos;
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
  const DASHED = "flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-stone-400 bg-surface p-2 text-center font-semibold text-stone-800 hover:bg-stone-100";
  /** The first tile, the cover, is the large one. */
  const size = (index: number) => (index === 0 ? "col-span-2 row-span-2" : "");
  const count = photos.length + pending.length;
  const free = Math.max(0, maxPhotos - count);
  const shownAt = opened ? photos.findIndex((photo) => photo.id === opened.id) : -1;
  const shown = photos[shownAt];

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
        <button type="button" onClick={pickFile} disabled={locked || full} aria-busy={isUploading} className="btn-primary shrink-0">
          {isUploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
          Add photos
        </button>
        {input}
      </div>
      )}

      <FormError message={error} />
      {progress && <p role="status" className="text-sm text-stone-600">Uploading {progress.at} of {progress.of}</p>}

      {isLoading && !loaded.current ? (
        <p role="status" className="flex items-center justify-center gap-2 py-6 text-sm text-stone-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading {candidateId ? "the" : "your"} photos...
        </p>
      ) : loadError ? (
        <ErrorState message={loadError} onRetry={loadPhotos} />
      ) : step && count === 0 ? (
        <button type="button" onClick={pickFile} disabled={locked} className={`${DASHED} aspect-[4/3] w-full`}>
          <ImagePlus className="h-8 w-8 text-brand-600" aria-hidden="true" />
          Add a photo
        </button>
      ) : (
        <>
          {!step && count === 0 && <p className="text-sm text-stone-600">Profiles with a clear, recent photo get more replies. JPEG, PNG or WebP.</p>}
          <ul className="grid grid-cols-3 gap-2">
            {photos.map((photo, index) => (
              <li key={photo.id} className={`relative aspect-square ${size(index)}`}>
                <button type="button" onClick={() => setOpened({ id: photo.id, view: "menu" })} disabled={locked} aria-haspopup="dialog" aria-label={index === 0 ? "Photo 1, cover photo. Options" : `Photo ${index + 1}. Options`} className="absolute inset-0 overflow-hidden rounded-2xl border border-stone-200 bg-stone-100">
                  <Photo photo={photo} name={name} tone={tone} />
                  {index === 0 && (
                    <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-black/65 px-2 py-0.5 text-xs font-medium text-white">
                      <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden="true" /> Cover photo
                    </span>
                  )}
                </button>
              </li>
            ))}
            {pending.map((item, at) => (
              <li key={item.key} className={`relative aspect-square overflow-hidden rounded-2xl border border-stone-200 bg-stone-100 ${size(photos.length + at)}`}>
                {/* A local preview of the chosen file: there is nothing for the image optimiser to do. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.url} alt="" className="absolute inset-0 h-full w-full object-cover opacity-60" />
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 overflow-y-auto p-1 text-center text-xs font-semibold">
                  {item.state === "uploading" ? (
                    <span role="status" className="rounded-full bg-black/65 p-2 text-white"><Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /><span className="sr-only">Uploading</span></span>
                  ) : (
                    <>
                      <span role="alert" className="rounded-lg bg-rose-50 px-2 py-1 text-rose-700">{item.message}</span>
                      {item.retry && <button type="button" disabled={locked} onClick={() => void upload([item])} className="min-h-[44px] rounded-lg bg-surface px-3 text-stone-900">Try again</button>}
                      <button type="button" disabled={locked} onClick={() => drop(item)} className="min-h-[44px] rounded-lg bg-surface px-3 text-stone-900">Remove</button>
                    </>
                  )}
                </div>
              </li>
            ))}
            {step
              ? free > 0 && (
                  <li className="aspect-square">
                    <button type="button" onClick={pickFile} disabled={locked} className={`${DASHED} h-full w-full text-sm`}>
                      <Plus className="h-6 w-6 text-brand-600" aria-hidden="true" />
                      Add another
                    </button>
                  </li>
                )
              : Array.from({ length: free }, (_, i) => (
                  <li key={i} className={`aspect-square ${size(count + i)}`}>
                    <button type="button" onClick={pickFile} disabled={locked} aria-label="Add a photo" className={`${DASHED} h-full w-full`}>
                      <Plus className="h-6 w-6 text-brand-600" aria-hidden="true" />
                    </button>
                  </li>
                ))}
          </ul>
        </>
      )}
      {showQuestion && (
        <div ref={question}>
          <ChoiceGroup label="Who can see the photos?" options={[{ value: "all", label: "All members" }, { value: "blur", label: "Blurred until a match" }]} value={chosen} error={unanswered ? questionError : undefined} selectOnMove={false} onChange={(next) => void choose(next)} />
        </div>
      )}
      {opened && shown && (
        <Sheet title={opened.view === "delete" ? "Delete this photo?" : shownAt === 0 ? "Cover photo" : `Photo ${shownAt + 1}`} size={opened.view === "view" ? "lg" : "sm"} onClose={() => setOpened(null)}>
          {opened.view === "menu" ? (
            <div className="divide-y divide-stone-200 py-1">
              <button type="button" className={ROW} onClick={() => setOpened({ ...opened, view: "view" })}><Eye className="h-4 w-4" aria-hidden="true" /> View</button>
              {shownAt > 0 && <button type="button" className={ROW} disabled={working} onClick={() => makeCover(shown.id)}><Star className="h-4 w-4" aria-hidden="true" /> Make cover</button>}
              <button type="button" className={`${ROW} text-rose-700`} onClick={() => setOpened({ ...opened, view: "delete" })}><Trash2 className="h-4 w-4" aria-hidden="true" /> Delete</button>
            </div>
          ) : opened.view === "view" ? (
            <PhotoCarousel photos={[shown]} name={name} tone={tone} contain className="h-[72dvh] bg-stone-900" />
          ) : (
            <div className="space-y-5 p-5">
              <p className="text-stone-700">It is removed from {staff ? "this" : "your"} profile for good.</p>
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setOpened(null)}>Cancel</Button>
                <Button variant="danger" busy={working} onClick={() => deletePhoto(shown.id)}>Delete photo</Button>
              </div>
            </div>
          )}
        </Sheet>
      )}
    </section>
  );
}
