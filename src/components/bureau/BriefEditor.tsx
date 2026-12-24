"use client";

import { useState } from "react";
import { messageOf, request } from "@/lib/client";
import { CITIES, COMMUNITY_CHOICES, DIETS, EDUCATIONS, MARITAL_STATUSES, RELIGIONS } from "@/lib/constants";
import { safeJsonArray } from "@/lib/matching";
import { Button, ChipGroup, SelectField, Sheet, SheetCancel, Switch, TextField, useToast, FormError } from "../ui";
import { HEIGHTS } from "../member/ProfileFields";
import type { Preference } from "../member/types";

export type Brief = Preference & { id: string; label: string; forClientName: string | null };

const AGES = Array.from({ length: 58 }, (_, i) => String(18 + i));

/** What a client's family is looking for, used to rank the directory. */
export function BriefEditor({ brief, clientNames, onSaved, onClose }: { brief: Brief | null; clientNames: string[]; onSaved: (b: Brief) => void; onClose: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    label: brief?.label ?? "",
    forClientName: brief?.forClientName ?? "",
    gender: brief?.gender ?? "",
    minAge: String(brief?.minAge ?? 21),
    maxAge: String(brief?.maxAge ?? 40),
    minHeightCm: String(brief?.minHeightCm ?? HEIGHTS[0].value),
    maxHeightCm: String(brief?.maxHeightCm ?? HEIGHTS[HEIGHTS.length - 1].value),
    minIncomeLakhs: brief?.minIncomeLakhs ? String(brief.minIncomeLakhs) : "",
    religions: safeJsonArray(brief?.religions),
    communities: safeJsonArray(brief?.communities),
    cities: safeJsonArray(brief?.cities),
    maritalStatuses: safeJsonArray(brief?.maritalStatuses),
    educations: safeJsonArray(brief?.educations),
    diets: safeJsonArray(brief?.diets),
    mustHaveReligion: brief?.mustHaveReligion ?? false,
    mustHaveLocation: brief?.mustHaveLocation ?? false,
  });
  const [initial] = useState(() => JSON.stringify(form));
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { preset } = await request<{ preset: Brief }>("/api/preferences", {
        method: "POST",
        json: {
          ...form,
          ...(brief ? { id: brief.id } : {}),
          forClientName: form.forClientName || null,
          minAge: Number(form.minAge),
          maxAge: Number(form.maxAge),
          minHeightCm: Number(form.minHeightCm),
          maxHeightCm: Number(form.maxHeightCm),
          minIncomeLakhs: Math.round(Number(form.minIncomeLakhs) || 0),
          mustHaveReligion: form.mustHaveReligion && form.religions.length > 0,
          mustHaveLocation: form.mustHaveLocation && form.cities.length > 0,
        },
      });
      toast("Brief saved.");
      onSaved(preset);
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  }

  return (
    <Sheet title={brief ? "Edit brief" : "New client brief"} size="lg" onClose={onClose} dirty={JSON.stringify(form) !== initial} footer={<div className="flex justify-end gap-2"><SheetCancel>Cancel</SheetCancel><Button type="submit" form="brief-form" busy={busy}>Save brief</Button></div>}>
      <form id="brief-form" onSubmit={save} className="space-y-6 p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Name of this brief" value={form.label} onChange={(label) => set({ label })} required maxLength={120} placeholder="e.g. Meera, first choice" />
          <SelectField label="For which client? (optional)" placeholder="No one in particular" value={form.forClientName} options={clientNames} onChange={(forClientName) => set({ forClientName })} />
          <SelectField label="Looking for a" placeholder="Choose" required value={form.gender} options={[{ value: "Female", label: "Bride" }, { value: "Male", label: "Groom" }]} onChange={(gender) => set({ gender })} />
          <TextField label="Minimum yearly income in lakhs (optional)" type="number" inputMode="numeric" min={0} max={500} value={form.minIncomeLakhs} onChange={(minIncomeLakhs) => set({ minIncomeLakhs })} />
          <SelectField label="Youngest age" value={form.minAge} options={AGES} onChange={(minAge) => set({ minAge })} />
          <SelectField label="Oldest age" value={form.maxAge} options={AGES} onChange={(maxAge) => set({ maxAge })} />
          <SelectField label="Shortest height" value={form.minHeightCm} options={HEIGHTS} onChange={(minHeightCm) => set({ minHeightCm })} />
          <SelectField label="Tallest height" value={form.maxHeightCm} options={HEIGHTS} onChange={(maxHeightCm) => set({ maxHeightCm })} />
        </div>
        <ChipGroup label="Religion" options={RELIGIONS} selected={form.religions} onChange={(religions) => set({ religions })} />
        <ChipGroup label="Community" options={COMMUNITY_CHOICES} selected={form.communities} onChange={(communities) => set({ communities })} />
        <ChipGroup label="City" options={CITIES} selected={form.cities} onChange={(cities) => set({ cities })} />
        <ChipGroup label="Marital status" options={MARITAL_STATUSES} selected={form.maritalStatuses} onChange={(maritalStatuses) => set({ maritalStatuses })} />
        <ChipGroup label="Education" options={EDUCATIONS} selected={form.educations} onChange={(educations) => set({ educations })} />
        <ChipGroup label="Diet" options={DIETS} selected={form.diets} onChange={(diets) => set({ diets })} />
        {(form.religions.length > 0 || form.cities.length > 0) && (
          <div className="divide-y divide-stone-200">
            {form.religions.length > 0 && <Switch label="Religion matters most" description="Rank anyone who doesn't fit much lower." checked={form.mustHaveReligion} onChange={(mustHaveReligion) => set({ mustHaveReligion })} />}
            {form.cities.length > 0 && <Switch label="City matters most" description="Rank anyone who doesn't fit much lower." checked={form.mustHaveLocation} onChange={(mustHaveLocation) => set({ mustHaveLocation })} />}
          </div>
        )}
        <FormError message={error} />
      </form>
    </Sheet>
  );
}
