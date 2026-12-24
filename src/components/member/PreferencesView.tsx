"use client";

import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { messageOf, request } from "@/lib/client";
import { CITIES, COMMUNITY_CHOICES, DIETS, EDUCATIONS, MARITAL_STATUSES, RELIGIONS } from "@/lib/constants";
import { safeJsonArray } from "@/lib/matching";
import { PageTitle } from "../AppShell";
import { Button, ChipGroup, SelectField, Switch, TextField, useToast } from "../ui";
import { HEIGHTS } from "./ProfileFields";
import type { Preference } from "./types";

const nearestHeight = (cm: number) =>
  HEIGHTS.reduce((a, b) => (Math.abs(Number(b.value) - cm) < Math.abs(Number(a.value) - cm) ? b : a)).value;

export function PreferencesView({ preference, myGender, onSaved, onBack }: { preference: Preference | null; myGender: string; onSaved: (p: Preference) => void; onBack: () => void }) {
  const toast = useToast();
  const lookingFor = myGender === "Male" ? "Female" : "Male";
  const floor = lookingFor === "Male" ? 21 : 18;
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    gender: preference?.gender && preference.gender !== "Any" ? preference.gender : lookingFor,
    minAge: String(Math.max(floor, preference?.minAge ?? floor)),
    maxAge: String(preference?.maxAge ?? 40),
    minHeightCm: nearestHeight(preference?.minHeightCm ?? 140),
    maxHeightCm: nearestHeight(preference?.maxHeightCm ?? 200),
    minIncomeLakhs: preference?.minIncomeLakhs ? String(preference.minIncomeLakhs) : "",
    religions: safeJsonArray(preference?.religions),
    communities: safeJsonArray(preference?.communities),
    cities: safeJsonArray(preference?.cities),
    maritalStatuses: safeJsonArray(preference?.maritalStatuses),
    educations: safeJsonArray(preference?.educations),
    diets: safeJsonArray(preference?.diets),
    mustHaveReligion: preference?.mustHaveReligion ?? false,
    mustHaveLocation: preference?.mustHaveLocation ?? false,
  });
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const ages = Array.from({ length: 75 - floor + 1 }, (_, i) => String(floor + i));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const { preference: saved } = await request<{ preference: Preference }>("/api/preferences", {
        method: "PUT",
        json: {
          ...form,
          minAge: Number(form.minAge),
          maxAge: Number(form.maxAge),
          minHeightCm: Number(form.minHeightCm),
          maxHeightCm: Number(form.maxHeightCm),
          minIncomeLakhs: Math.round(Number(form.minIncomeLakhs) || 0),
          mustHaveReligion: form.mustHaveReligion && form.religions.length > 0,
          mustHaveLocation: form.mustHaveLocation && form.cities.length > 0,
        },
      });
      toast("Preferences saved. Your matches are updated.");
      onSaved(saved);
    } catch (err) {
      toast.error(messageOf(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="max-w-3xl">
      <Button variant="quiet" className="-ml-3 mb-2" onClick={onBack}><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back</Button>
      <PageTitle title="Who you're looking for">Age range decides who you see. Everything else ranks them, unless you mark it as essential. Leave a list empty if you&apos;re open to anyone.</PageTitle>
      <div className="space-y-4">
        <section className="card grid grid-cols-2 gap-4 p-5">
          <SelectField label="Youngest age" value={form.minAge} options={ages} onChange={(minAge) => set({ minAge })} />
          <SelectField label="Oldest age" value={form.maxAge} options={ages} onChange={(maxAge) => set({ maxAge })} />
          <SelectField label="Shortest height" value={form.minHeightCm} options={HEIGHTS} onChange={(minHeightCm) => set({ minHeightCm })} />
          <SelectField label="Tallest height" value={form.maxHeightCm} options={HEIGHTS} onChange={(maxHeightCm) => set({ maxHeightCm })} />
        </section>
        <section className="card space-y-4 p-5">
          <ChipGroup label="Religion" options={RELIGIONS} selected={form.religions} onChange={(religions) => set({ religions })} />
          {form.religions.length > 0 && <Switch label="Religion is essential" description="Hide everyone who doesn't fit this." checked={form.mustHaveReligion} onChange={(mustHaveReligion) => set({ mustHaveReligion })} />}
          <ChipGroup label="Community" options={COMMUNITY_CHOICES} selected={form.communities} onChange={(communities) => set({ communities })} />
        </section>
        <section className="card space-y-4 p-5">
          <ChipGroup label="City" options={CITIES} selected={form.cities} onChange={(cities) => set({ cities })} />
          {form.cities.length > 0 && <Switch label="City is essential" description="Hide everyone who doesn't fit this." checked={form.mustHaveLocation} onChange={(mustHaveLocation) => set({ mustHaveLocation })} />}
        </section>
        <section className="card space-y-5 p-5">
          <ChipGroup label="Marital status" options={MARITAL_STATUSES} selected={form.maritalStatuses} onChange={(maritalStatuses) => set({ maritalStatuses })} />
          <ChipGroup label="Education" options={EDUCATIONS} selected={form.educations} onChange={(educations) => set({ educations })} />
          <ChipGroup label="Diet" options={DIETS} selected={form.diets} onChange={(diets) => set({ diets })} />
          <TextField label="Minimum yearly income in lakhs (optional)" type="number" inputMode="numeric" min={0} max={500} value={form.minIncomeLakhs} onChange={(minIncomeLakhs) => set({ minIncomeLakhs })} className="max-w-xs" />
        </section>
      </div>
      <div className="sticky bottom-[calc(60px+env(safe-area-inset-bottom))] -mx-4 mt-5 border-t border-stone-200 bg-canvas/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:bottom-0 lg:mx-0 lg:px-0">
        <Button type="submit" busy={busy} className="w-full sm:w-auto sm:px-8">Save preferences</Button>
      </div>
    </form>
  );
}
