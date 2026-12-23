"use client";

import { ArrowLeft, Check } from "lucide-react";
import { useState } from "react";
import { messageOf, request } from "@/lib/client";
import { useSignOut } from "../AppShell";
import { ProfilePhotosManager } from "../ProfilePhotosManager";
import { Button, Switch, FormError } from "../ui";
import { Logo } from "../ui/Logo";
import { profileDraft, SECTIONS, SectionFields, sectionPayload, type SectionKey } from "./ProfileFields";
import type { MyProfile } from "./types";

const STEPS: (SectionKey | "photos")[] = ["basics", "roots", "career", "family", "about", "photos"];
const SHORT = ["Basics", "Roots", "Work", "Family", "About", "Photos"];

function firstIncomplete(p: MyProfile): number {
  if (!p.religion || !p.community || !p.motherTongue || !p.city) return 0;
  if (!p.education || !p.profession) return 2;
  if (p.about.trim().length < 40) return 3;
  return 5;
}

export function Onboarding({ profile, onDone }: { profile: MyProfile; onDone: (p: MyProfile) => void }) {
  const [step, setStep] = useState(() => firstIncomplete(profile));
  const [draft, setDraft] = useState(() => profileDraft(profile));
  const [privacy, setPrivacy] = useState({
    blurPhotos: profile.blurPhotos,
    visibleToBureaus: profile.visibleToBureaus,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { signOut } = useSignOut();
  const key = STEPS[step];
  const last = step === STEPS.length - 1;

  async function next(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const json = key === "photos" ? { ...sectionPayload("contact", draft), ...privacy, completeOnboarding: true } : sectionPayload(key, draft);
      const { profile: saved } = await request<{ profile: MyProfile }>("/api/profile", { method: "PATCH", json });
      if (last) {
        onDone(saved);
        return;
      }
      setStep(step + 1);
      window.scrollTo(0, 0);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-dvh pb-10">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-5 pb-3 pt-[max(1.25rem,env(safe-area-inset-top))]">
        <Logo />
        <button type="button" onClick={signOut} className="btn-quiet">Finish later</button>
      </header>
      <main className="mx-auto max-w-3xl px-4 sm:px-5">
        {/* Beads on a thread: one per step. */}
        <ol className="relative mx-2 my-6 flex justify-between" aria-label="Progress">
          <span className="absolute inset-x-3 top-3 h-0.5 bg-stone-300" aria-hidden="true" />
          <span className="absolute left-3 top-3 h-0.5 bg-marigold transition-[width] duration-500" style={{ width: `calc((100% - 1.5rem) * ${step / (STEPS.length - 1)})` }} aria-hidden="true" />
          {SHORT.map((label, i) => (
            <li key={label} aria-current={i === step ? "step" : undefined} className="relative flex w-6 flex-col items-center">
              <span className={`flex h-6 w-6 items-center justify-center rounded-full border-2 text-xs font-bold ${i < step ? "border-marigold bg-marigold text-plum-deep" : i === step ? "border-marigold bg-surface text-stone-900" : "border-stone-300 bg-canvas text-stone-500"}`}>
                {i < step ? <Check className="h-3.5 w-3.5" strokeWidth={3} aria-label="Done" /> : i + 1}
              </span>
              <span className={`mt-1.5 text-xs ${i === step ? "font-semibold text-stone-900" : "text-stone-500"}`}>{label}</span>
            </li>
          ))}
        </ol>

        <form onSubmit={next}>
          <h1 className="font-serif text-3xl text-stone-900 sm:text-4xl">{key === "photos" ? "Photos and privacy" : SECTIONS[key].title}</h1>
          <p className="mb-5 mt-1 text-stone-600">
            {key === "photos" ? "Photos are optional and you can add them later. You decide who sees what." : SECTIONS[key].intro}
          </p>
          {key === "photos" ? (
            <div className="space-y-4">
              <ProfilePhotosManager name={draft.fullName} tone={profile.avatarTone} />
              <div className="card divide-y divide-stone-200 px-5 py-2">
                <Switch label="Blur my photos until we match" description="People see a soft preview until you accept each other." checked={privacy.blurPhotos} onChange={(blurPhotos) => setPrivacy({ ...privacy, blurPhotos })} />
                <Switch label="Let verified marriage bureaus find me" description="Approved bureaus can suggest introductions. You still decide on each one." checked={privacy.visibleToBureaus} onChange={(visibleToBureaus) => setPrivacy({ ...privacy, visibleToBureaus })} />
              </div>
              <div className="card p-5">
                <h2 className="font-semibold">{SECTIONS.contact.title}</h2>
                <p className="mb-4 text-sm text-stone-600">Shared only with people you match with.</p>
                <SectionFields section="contact" draft={draft} set={(patch) => setDraft((d) => ({ ...d, ...patch }))} />
              </div>
            </div>
          ) : (
            <div className="card p-5 sm:p-6">
              <SectionFields section={key} draft={draft} set={(patch) => setDraft((d) => ({ ...d, ...patch }))} />
            </div>
          )}
          <FormError message={error} className="mt-4" />
          <div className="mt-6 flex justify-between gap-3">
            {step > 0 ? (
              <Button variant="quiet" onClick={() => { setError(""); setStep(step - 1); }}><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back</Button>
            ) : <span />}
            <Button type="submit" busy={busy} className="px-7">{last ? "Show my profile" : "Save and continue"}</Button>
          </div>
        </form>
      </main>
    </div>
  );
}
